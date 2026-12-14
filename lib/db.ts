import { Platform } from "react-native";
import type {
  ContinueItem,
  Episode,
  ExportBundle,
  LibraryEntry,
  MediaSource,
  MediaType,
  ProfileStats,
  Show,
  ShowStatus,
  WatchHistoryItem,
} from "./types";

/**
 * Episodes don't carry a runtime, so watch time is estimated from a typical TV
 * episode length. This mirrors how other trackers approximate total time.
 */
export const AVG_EPISODE_MINUTES = 42;

/** Setting key holding TV Time's exact total watch time (seconds) from import. */
export const SETTING_TVTIME_RUNTIME_SEC = "tvtime_total_runtime_sec";

function normalizeShow(row: Show | Record<string, unknown>): Show {
  const s = row as Show;
  return {
    ...s,
    media_type: s.media_type === "movie" ? "movie" : "tv",
    source: (s.source === "tvtime" ? "tvtime" : "manual") as MediaSource,
    watched_at: s.watched_at ?? null,
  };
}

/**
 * Storage layer for Episodic.
 *
 * Native (iOS/Android) uses expo-sqlite with real `shows` / `episodes` /
 * `settings` tables. Web uses a localStorage-backed store that implements the
 * exact same high-level API, because expo-sqlite on web needs COOP/COEP headers
 * that the Expo dev server does not set by default. The UI only ever calls the
 * high-level functions exported at the bottom of this file, so it does not care
 * which backend is active.
 */

interface Backend {
  init(): Promise<void>;
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;
  getShows(status?: ShowStatus, mediaType?: MediaType): Promise<Show[]>;
  getShow(id: number, mediaType?: MediaType): Promise<Show | null>;
  upsertShow(show: Show): Promise<void>;
  setShowStatus(
    id: number,
    status: ShowStatus,
    mediaType?: MediaType
  ): Promise<void>;
  setMovieWatched(
    id: number,
    watched: boolean,
    mediaType?: MediaType
  ): Promise<void>;
  removeShow(id: number, mediaType?: MediaType): Promise<void>;
  getEpisodes(showId: number): Promise<Episode[]>;
  upsertEpisodes(episodes: Episode[]): Promise<void>;
  setEpisodeWatched(
    showId: number,
    season: number,
    number: number,
    watched: boolean
  ): Promise<void>;
  setSeasonWatched(
    showId: number,
    season: number,
    watched: boolean
  ): Promise<void>;
  allEpisodes(): Promise<Episode[]>;
  getAllSettings(): Promise<Record<string, string>>;
  clearAll(): Promise<void>;
  /** Write rows exactly as given (used by cloud sync; never re-marked dirty). */
  applyRemote(changes: RemoteChanges): Promise<void>;
}

/** Rows pulled from the cloud, applied verbatim to local storage. */
export interface RemoteChanges {
  shows: Show[];
  deletedShows: { id: number; media_type: MediaType }[];
  episodes: Episode[];
  deletedEpisodes: { show_id: number; season: number; number: number }[];
  settings: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Native SQLite backend
// ---------------------------------------------------------------------------

function createSqliteBackend(): Backend {
  // Lazy require so web bundles never touch expo-sqlite.
  const SQLite = require("expo-sqlite");
  let dbPromise: Promise<any> | null = null;

  async function db() {
    if (!dbPromise) {
      dbPromise = SQLite.openDatabaseAsync("episodic.db");
    }
    return dbPromise;
  }

  return {
    async init() {
      const d = await db();
      await d.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS shows (
          media_type TEXT NOT NULL DEFAULT 'tv',
          id INTEGER NOT NULL,
          title TEXT NOT NULL,
          poster_path TEXT,
          overview TEXT,
          first_air_date TEXT,
          status TEXT NOT NULL DEFAULT 'watching',
          added_at INTEGER NOT NULL,
          source TEXT NOT NULL DEFAULT 'manual',
          watched_at INTEGER,
          PRIMARY KEY (media_type, id)
        );
        CREATE TABLE IF NOT EXISTS episodes (
          show_id INTEGER NOT NULL,
          season INTEGER NOT NULL,
          number INTEGER NOT NULL,
          title TEXT,
          air_date TEXT,
          watched_at INTEGER,
          still_path TEXT,
          PRIMARY KEY (show_id, season, number)
        );
        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT
        );
      `);
      // Migrate legacy shows table (id-only PK) to composite (media_type, id).
      const showCols: { name: string }[] = await d.getAllAsync(
        "PRAGMA table_info(shows)"
      );
      const colNames = new Set(showCols.map((c) => c.name));
      if (!colNames.has("media_type")) {
        // Old table may or may not already have `source` (added in an earlier
        // migration). Build the SELECT list accordingly so we never reference
        // a missing column.
        const sourceExpr = colNames.has("source")
          ? "COALESCE(source, 'manual')"
          : "'manual'";
        await d.execAsync(`
          DROP TABLE IF EXISTS shows_v2;
          CREATE TABLE shows_v2 (
            media_type TEXT NOT NULL DEFAULT 'tv',
            id INTEGER NOT NULL,
            title TEXT NOT NULL,
            poster_path TEXT,
            overview TEXT,
            first_air_date TEXT,
            status TEXT NOT NULL DEFAULT 'watching',
            added_at INTEGER NOT NULL,
            source TEXT NOT NULL DEFAULT 'manual',
            watched_at INTEGER,
            PRIMARY KEY (media_type, id)
          );
          INSERT OR IGNORE INTO shows_v2
            (media_type, id, title, poster_path, overview, first_air_date, status, added_at, source, watched_at)
          SELECT 'tv', id, title, poster_path, overview, first_air_date, status, added_at,
            ${sourceExpr}, NULL
          FROM shows;
          DROP TABLE shows;
          ALTER TABLE shows_v2 RENAME TO shows;
        `);
      } else {
        if (!colNames.has("source")) {
          await d.execAsync(
            "ALTER TABLE shows ADD COLUMN source TEXT NOT NULL DEFAULT 'manual'"
          );
        }
        if (!colNames.has("watched_at")) {
          await d.execAsync("ALTER TABLE shows ADD COLUMN watched_at INTEGER");
        }
      }
      const epCols: { name: string }[] = await d.getAllAsync(
        "PRAGMA table_info(episodes)"
      );
      if (!epCols.some((c) => c.name === "still_path")) {
        await d.execAsync("ALTER TABLE episodes ADD COLUMN still_path TEXT");
      }
    },

    async getSetting(key) {
      const d = await db();
      const row = await d.getFirstAsync(
        "SELECT value FROM settings WHERE key = ?",
        [key]
      );
      return row ? (row.value as string) : null;
    },

    async setSetting(key, value) {
      const d = await db();
      await d.runAsync(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [key, value]
      );
    },

    async getShows(status, mediaType) {
      const d = await db();
      let sql = "SELECT * FROM shows";
      const params: (string | number)[] = [];
      const where: string[] = [];
      if (status) {
        where.push("status = ?");
        params.push(status);
      }
      if (mediaType) {
        where.push("media_type = ?");
        params.push(mediaType);
      }
      if (where.length) sql += ` WHERE ${where.join(" AND ")}`;
      sql += " ORDER BY added_at DESC";
      const rows = await d.getAllAsync(sql, params);
      return (rows as Show[]).map(normalizeShow);
    },

    async getShow(id, mediaType = "tv") {
      const d = await db();
      const row = await d.getFirstAsync(
        "SELECT * FROM shows WHERE id = ? AND media_type = ?",
        [id, mediaType]
      );
      return row ? normalizeShow(row as Show) : null;
    },

    async upsertShow(show) {
      const d = await db();
      const mediaType = show.media_type ?? "tv";
      await d.runAsync(
        `INSERT INTO shows (media_type, id, title, poster_path, overview, first_air_date, status, added_at, source, watched_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(media_type, id) DO UPDATE SET
           title = excluded.title,
           poster_path = excluded.poster_path,
           overview = excluded.overview,
           first_air_date = excluded.first_air_date,
           source = COALESCE(excluded.source, shows.source),
           watched_at = COALESCE(excluded.watched_at, shows.watched_at)`,
        [
          mediaType,
          show.id,
          show.title,
          show.poster_path,
          show.overview,
          show.first_air_date,
          show.status,
          show.added_at,
          show.source ?? "manual",
          show.watched_at ?? null,
        ]
      );
    },

    async setShowStatus(id, status, mediaType = "tv") {
      const d = await db();
      await d.runAsync(
        "UPDATE shows SET status = ? WHERE id = ? AND media_type = ?",
        [status, id, mediaType]
      );
    },

    async setMovieWatched(id, watched, mediaType = "movie") {
      const d = await db();
      await d.runAsync(
        "UPDATE shows SET watched_at = ?, status = ? WHERE id = ? AND media_type = ?",
        [watched ? Date.now() : null, watched ? "completed" : "watching", id, mediaType]
      );
    },

    async removeShow(id, mediaType = "tv") {
      const d = await db();
      if (mediaType === "tv") {
        await d.runAsync("DELETE FROM episodes WHERE show_id = ?", [id]);
      }
      await d.runAsync(
        "DELETE FROM shows WHERE id = ? AND media_type = ?",
        [id, mediaType]
      );
    },

    async getEpisodes(showId) {
      const d = await db();
      return d.getAllAsync(
        "SELECT * FROM episodes WHERE show_id = ? ORDER BY season, number",
        [showId]
      );
    },

    async upsertEpisodes(episodes) {
      if (episodes.length === 0) return;
      const d = await db();
      await d.withTransactionAsync(async () => {
        for (const e of episodes) {
          await d.runAsync(
            `INSERT INTO episodes (show_id, season, number, title, air_date, watched_at, still_path)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(show_id, season, number) DO UPDATE SET
               title = excluded.title,
               air_date = excluded.air_date,
               still_path = COALESCE(excluded.still_path, episodes.still_path),
               -- Fill in a watch the row doesn't have yet (e.g. re-running an
               -- import) but never clear or overwrite one.
               watched_at = COALESCE(episodes.watched_at, excluded.watched_at)`,
            [
              e.show_id,
              e.season,
              e.number,
              e.title,
              e.air_date,
              e.watched_at,
              e.still_path ?? null,
            ]
          );
        }
      });
    },

    async setEpisodeWatched(showId, season, number, watched) {
      const d = await db();
      await d.runAsync(
        "UPDATE episodes SET watched_at = ? WHERE show_id = ? AND season = ? AND number = ?",
        [watched ? Date.now() : null, showId, season, number]
      );
    },

    async setSeasonWatched(showId, season, watched) {
      const d = await db();
      await d.runAsync(
        "UPDATE episodes SET watched_at = ? WHERE show_id = ? AND season = ?",
        [watched ? Date.now() : null, showId, season]
      );
    },

    async allEpisodes() {
      const d = await db();
      return d.getAllAsync("SELECT * FROM episodes ORDER BY show_id, season, number");
    },

    async getAllSettings() {
      const d = await db();
      const rows: { key: string; value: string | null }[] = await d.getAllAsync(
        "SELECT key, value FROM settings"
      );
      const out: Record<string, string> = {};
      for (const r of rows) if (r.value != null) out[r.key] = r.value;
      return out;
    },

    async clearAll() {
      const d = await db();
      await d.execAsync(
        "DELETE FROM episodes; DELETE FROM shows; DELETE FROM settings;"
      );
    },

    async applyRemote(c) {
      const d = await db();
      await d.withTransactionAsync(async () => {
        for (const x of c.deletedShows) {
          if (x.media_type === "tv") {
            await d.runAsync("DELETE FROM episodes WHERE show_id = ?", [x.id]);
          }
          await d.runAsync(
            "DELETE FROM shows WHERE id = ? AND media_type = ?",
            [x.id, x.media_type]
          );
        }
        for (const sh of c.shows) {
          await d.runAsync(
            `INSERT OR REPLACE INTO shows (media_type, id, title, poster_path, overview, first_air_date, status, added_at, source, watched_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              sh.media_type,
              sh.id,
              sh.title,
              sh.poster_path,
              sh.overview,
              sh.first_air_date,
              sh.status,
              sh.added_at,
              sh.source,
              sh.watched_at,
            ]
          );
        }
        for (const e of c.deletedEpisodes) {
          await d.runAsync(
            "DELETE FROM episodes WHERE show_id = ? AND season = ? AND number = ?",
            [e.show_id, e.season, e.number]
          );
        }
        for (const e of c.episodes) {
          await d.runAsync(
            `INSERT OR REPLACE INTO episodes (show_id, season, number, title, air_date, watched_at, still_path)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [e.show_id, e.season, e.number, e.title, e.air_date, e.watched_at, e.still_path ?? null]
          );
        }
        for (const [k, v] of Object.entries(c.settings)) {
          await d.runAsync(
            "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [k, v]
          );
        }
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Web (localStorage) backend
// ---------------------------------------------------------------------------

function createWebBackend(): Backend {
  const KEY = "episodic.store.v1";

  interface Snapshot {
    shows: Show[];
    episodes: Episode[];
    settings: Record<string, string>;
  }

  // The whole library is parsed ONCE and kept in memory. Every query used to
  // JSON.parse the full localStorage blob (and the library/home queries did
  // it once per show), which pinned the CPU on phones with big libraries.
  let cache: Snapshot | null = null;
  let byShow: Map<number, Episode[]> | null = null;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  function read(): Snapshot {
    if (cache) return cache;
    try {
      const raw =
        typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
      if (raw) cache = JSON.parse(raw) as Snapshot;
    } catch {
      // ignore corrupt storage
    }
    if (!cache) cache = { shows: [], episodes: [], settings: {} };
    return cache;
  }

  function episodesByShow(): Map<number, Episode[]> {
    if (byShow) return byShow;
    byShow = new Map();
    for (const e of read().episodes) {
      const list = byShow.get(e.show_id);
      if (list) list.push(e);
      else byShow.set(e.show_id, [e]);
    }
    return byShow;
  }

  function flush() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (cache && typeof localStorage !== "undefined") {
      localStorage.setItem(KEY, JSON.stringify(cache));
    }
  }

  // Serializing a multi-MB library on every tap is expensive, so writes are
  // batched; anything pending is flushed when the app is hidden or closed.
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
    window.addEventListener("pagehide", flush);
  }

  function write(snap: Snapshot) {
    cache = snap;
    byShow = null;
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(flush, 400);
  }

  const epKey = (e: { show_id: number; season: number; number: number }) =>
    `${e.show_id}:${e.season}:${e.number}`;

  return {
    async init() {
      read();
    },

    async getSetting(key) {
      return read().settings[key] ?? null;
    },

    async setSetting(key, value) {
      const s = read();
      s.settings[key] = value;
      write(s);
    },

    async getShows(status, mediaType) {
      const s = read();
      let list = s.shows;
      if (status) list = list.filter((x) => x.status === status);
      if (mediaType) list = list.filter((x) => (x.media_type ?? "tv") === mediaType);
      return [...list].map(normalizeShow).sort((a, b) => b.added_at - a.added_at);
    },

    async getShow(id, mediaType = "tv") {
      const found = read().shows.find(
        (x) => x.id === id && (x.media_type ?? "tv") === mediaType
      );
      return found ? normalizeShow(found) : null;
    },

    async upsertShow(show) {
      const s = read();
      const mediaType = show.media_type ?? "tv";
      const existing = s.shows.find(
        (x) => x.id === show.id && (x.media_type ?? "tv") === mediaType
      );
      if (existing) {
        existing.title = show.title;
        existing.poster_path = show.poster_path;
        existing.overview = show.overview;
        existing.first_air_date = show.first_air_date;
        existing.media_type = mediaType;
        if (show.source) existing.source = show.source;
        if (show.watched_at !== undefined) existing.watched_at = show.watched_at;
      } else {
        s.shows.push({
          ...show,
          media_type: mediaType,
          source: show.source ?? "manual",
          watched_at: show.watched_at ?? null,
        });
      }
      write(s);
    },

    async setShowStatus(id, status, mediaType = "tv") {
      const s = read();
      const show = s.shows.find(
        (x) => x.id === id && (x.media_type ?? "tv") === mediaType
      );
      if (show) show.status = status;
      write(s);
    },

    async setMovieWatched(id, watched, mediaType = "movie") {
      const s = read();
      const show = s.shows.find(
        (x) => x.id === id && (x.media_type ?? "tv") === mediaType
      );
      if (show) {
        show.watched_at = watched ? Date.now() : null;
        show.status = watched ? "completed" : "watching";
      }
      write(s);
    },

    async removeShow(id, mediaType = "tv") {
      const s = read();
      s.shows = s.shows.filter(
        (x) => !(x.id === id && (x.media_type ?? "tv") === mediaType)
      );
      if (mediaType === "tv") {
        s.episodes = s.episodes.filter((e) => e.show_id !== id);
      }
      write(s);
    },

    async getEpisodes(showId) {
      // Copies, so later in-place writes never alter data React already holds.
      return (episodesByShow().get(showId) ?? [])
        .map((e) => ({ ...e }))
        .sort((a, b) => a.season - b.season || a.number - b.number);
    },

    async upsertEpisodes(episodes) {
      const s = read();
      const map = new Map(s.episodes.map((e) => [epKey(e), e]));
      for (const e of episodes) {
        const found = map.get(epKey(e));
        if (found) {
          found.title = e.title;
          found.air_date = e.air_date;
          if (e.still_path != null) found.still_path = e.still_path;
          if (found.watched_at == null && e.watched_at != null) {
            found.watched_at = e.watched_at;
          }
        } else {
          map.set(epKey(e), { ...e });
        }
      }
      s.episodes = [...map.values()];
      write(s);
    },

    async setEpisodeWatched(showId, season, number, watched) {
      const s = read();
      const e = s.episodes.find(
        (x) => x.show_id === showId && x.season === season && x.number === number
      );
      if (e) e.watched_at = watched ? Date.now() : null;
      write(s);
    },

    async setSeasonWatched(showId, season, watched) {
      const s = read();
      const now = Date.now();
      for (const e of s.episodes) {
        if (e.show_id === showId && e.season === season) {
          e.watched_at = watched ? now : null;
        }
      }
      write(s);
    },

    async allEpisodes() {
      return read().episodes.map((e) => ({ ...e })).sort(
        (a, b) =>
          a.show_id - b.show_id || a.season - b.season || a.number - b.number
      );
    },

    async getAllSettings() {
      return { ...read().settings };
    },

    async clearAll() {
      write({ shows: [], episodes: [], settings: {} });
    },

    async applyRemote(c) {
      const s = read();
      const showKey = (x: { id: number; media_type?: MediaType }) =>
        `${x.media_type ?? "tv"}:${x.id}`;
      const shows = new Map(s.shows.map((x) => [showKey(x), x]));
      const eps = new Map(s.episodes.map((e) => [epKey(e), e]));
      for (const x of c.deletedShows) {
        shows.delete(showKey(x));
        if (x.media_type === "tv") {
          for (const [k, e] of eps) if (e.show_id === x.id) eps.delete(k);
        }
      }
      for (const sh of c.shows) shows.set(showKey(sh), { ...sh });
      for (const e of c.deletedEpisodes) eps.delete(epKey(e));
      for (const e of c.episodes) eps.set(epKey(e), { ...e });
      s.shows = [...shows.values()];
      s.episodes = [...eps.values()];
      Object.assign(s.settings, c.settings);
      write(s);
    },
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const rawBackend: Backend =
  Platform.OS === "web" ? createWebBackend() : createSqliteBackend();

// ---------------------------------------------------------------------------
// Change tracking (for cloud sync)
// ---------------------------------------------------------------------------

/**
 * A local change, described at the granularity sync needs to push it:
 *  - show:<media_type>:<id>       one show/movie row (or its deletion)
 *  - ep:<show_id>:<season>:<num>  one episode
 *  - season:<show_id>:<season>    every episode of a season
 *  - eps:<show_id>                every episode of a show
 *  - setting:<key>                one setting
 *  - all                          everything (after "clear all data")
 */
export type ChangeKey = string;

let changeListener: ((keys: ChangeKey[]) => void) | null = null;
/** Writes made before sync attached (e.g. startup reconciliation). */
let earlyChanges = new Set<ChangeKey>();

/** Called by the sync engine to learn about local writes. */
export function setChangeListener(fn: ((keys: ChangeKey[]) => void) | null) {
  changeListener = fn;
  if (fn && earlyChanges.size) {
    const keys = [...earlyChanges];
    earlyChanges = new Set();
    fn(keys);
  }
}

function changed(...keys: ChangeKey[]) {
  if (!keys.length) return;
  if (changeListener) changeListener(keys);
  else for (const k of keys) earlyChanges.add(k);
}

/** Wraps a backend so every write reports what it touched. */
function tracked(b: Backend): Backend {
  return {
    ...b,
    async setSetting(key, value) {
      await b.setSetting(key, value);
      changed(`setting:${key}`);
    },
    async upsertShow(show) {
      await b.upsertShow(show);
      changed(`show:${show.media_type ?? "tv"}:${show.id}`);
    },
    async setShowStatus(id, status, mediaType = "tv") {
      await b.setShowStatus(id, status, mediaType);
      changed(`show:${mediaType}:${id}`);
    },
    async setMovieWatched(id, watched, mediaType = "movie") {
      await b.setMovieWatched(id, watched, mediaType);
      changed(`show:${mediaType}:${id}`);
    },
    async removeShow(id, mediaType = "tv") {
      await b.removeShow(id, mediaType);
      changed(`show:${mediaType}:${id}`);
    },
    async upsertEpisodes(episodes) {
      await b.upsertEpisodes(episodes);
      changed(...[...new Set(episodes.map((e) => `eps:${e.show_id}`))]);
    },
    async setEpisodeWatched(showId, season, number, watched) {
      await b.setEpisodeWatched(showId, season, number, watched);
      changed(`ep:${showId}:${season}:${number}`);
    },
    async setSeasonWatched(showId, season, watched) {
      await b.setSeasonWatched(showId, season, watched);
      changed(`season:${showId}:${season}`);
    },
    async clearAll() {
      await b.clearAll();
      changed("all");
    },
  };
}

const backend: Backend = tracked(rawBackend);

/** Untracked access for the sync engine: reads, and applying pulled rows. */
export const syncStore = {
  getShows: () => rawBackend.getShows(),
  getShow: (id: number, mediaType: MediaType) => rawBackend.getShow(id, mediaType),
  getEpisodes: (showId: number) => rawBackend.getEpisodes(showId),
  allEpisodes: () => rawBackend.allEpisodes(),
  getSetting: (key: string) => rawBackend.getSetting(key),
  getAllSettings: () => rawBackend.getAllSettings(),
  applyRemote: (c: RemoteChanges) => rawBackend.applyRemote(c),
};

let initPromise: Promise<void> | null = null;

export function initDb(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await backend.init();
      // Fix statuses for libraries imported before auto-complete existed.
      await reconcileLibraryCompletion();
    })();
  }
  return initPromise;
}

export const getSetting = (key: string) => backend.getSetting(key);
export const setSetting = (key: string, value: string) =>
  backend.setSetting(key, value);

export const getShows = (status?: ShowStatus, mediaType?: MediaType) =>
  backend.getShows(status, mediaType);
export const getShow = (id: number, mediaType: MediaType = "tv") =>
  backend.getShow(id, mediaType);
export const upsertShow = (show: Show) => backend.upsertShow(show);
export const setShowStatus = (
  id: number,
  status: ShowStatus,
  mediaType: MediaType = "tv"
) => backend.setShowStatus(id, status, mediaType);
export const setMovieWatched = (id: number, watched: boolean) =>
  backend.setMovieWatched(id, watched, "movie");
export const removeShow = (id: number, mediaType: MediaType = "tv") =>
  backend.removeShow(id, mediaType);

export const getEpisodes = (showId: number) => backend.getEpisodes(showId);
export const upsertEpisodes = (episodes: Episode[]) =>
  backend.upsertEpisodes(episodes);

/** Regular seasons only — specials (season 0) don't block completion. */
function isMainSeason(season: number): boolean {
  return season > 0;
}

function isReleased(airDate: string | null): boolean {
  if (!airDate) return true; // unknown air date: treat as available
  const t = Date.parse(airDate);
  if (Number.isNaN(t)) return true;
  return t <= Date.now();
}

/**
 * True when every released main-season episode is watched.
 * Specials and unaired future episodes don't count — so unfinished airings
 * stay watching, and missing specials don't block completion.
 */
function isFullyWatched(episodes: Episode[]): boolean {
  const main = episodes.filter((e) => isMainSeason(e.season));
  if (main.length === 0) return false;
  if (main.some((e) => !isReleased(e.air_date))) return false;
  return main.every((e) => e.watched_at != null);
}

/**
 * Auto-mark a show completed once all main seasons are watched.
 * When `demote` is true (manual watch toggles), unwatching moves completed
 * back to watching. Import/startup reconciliation only promotes — it must not
 * wipe TV Time "archived" status when TMDB matching is incomplete.
 */
export async function syncShowCompletion(
  showId: number,
  { demote = true }: { demote?: boolean } = {}
): Promise<void> {
  const show = await backend.getShow(showId, "tv");
  if (!show || show.status === "dropped" || show.status === "paused") return;

  const eps = await backend.getEpisodes(showId);
  const done = isFullyWatched(eps);

  if (done && show.status !== "completed") {
    await backend.setShowStatus(showId, "completed");
  } else if (demote && !done && show.status === "completed") {
    await backend.setShowStatus(showId, "watching");
  }
}

/** Promote fully-watched library shows to completed (no demotion). */
export async function reconcileLibraryCompletion(): Promise<void> {
  const shows = await backend.getShows();
  const allEps = await backend.allEpisodes();
  const byShow = new Map<number, Episode[]>();
  for (const e of allEps) {
    let list = byShow.get(e.show_id);
    if (!list) {
      list = [];
      byShow.set(e.show_id, list);
    }
    list.push(e);
  }
  for (const show of shows) {
    if (show.media_type === "movie") continue;
    if (
      show.status === "dropped" ||
      show.status === "paused" ||
      show.status === "completed"
    )
      continue;
    const eps = byShow.get(show.id) ?? [];
    if (isFullyWatched(eps)) {
      await backend.setShowStatus(show.id, "completed");
    }
  }
}

export async function setEpisodeWatched(
  showId: number,
  season: number,
  number: number,
  watched: boolean
): Promise<void> {
  await backend.setEpisodeWatched(showId, season, number, watched);
  await syncShowCompletion(showId);
}

/** Mark several episodes watched in one go, then sync completion once. */
export async function setEpisodesWatched(
  showId: number,
  targets: { season: number; number: number }[]
): Promise<void> {
  for (const t of targets) {
    await backend.setEpisodeWatched(showId, t.season, t.number, true);
  }
  await syncShowCompletion(showId);
}

export async function setSeasonWatched(
  showId: number,
  season: number,
  watched: boolean
): Promise<void> {
  await backend.setSeasonWatched(showId, season, watched);
  await syncShowCompletion(showId);
}

/** Next unwatched episode per "watching" show, plus progress counts. */
export async function getContinueWatching(): Promise<ContinueItem[]> {
  const shows = (await backend.getShows("watching", "tv")).filter(
    (s) => s.media_type === "tv"
  );
  const items: ContinueItem[] = [];
  for (const show of shows) {
    const eps = await backend.getEpisodes(show.id);
    // Specials are optional; progress and "next up" ignore season 0.
    const main = eps.filter((e) => isMainSeason(e.season));
    const aired = main.filter((e) => isReleased(e.air_date));
    const totalCount = main.length;
    const watchedCount = main.filter((e) => e.watched_at != null).length;
    const next = aired.find((e) => e.watched_at == null);
    if (next) {
      const lastWatchedAt = eps.reduce(
        (max, e) => (e.watched_at != null && e.watched_at > max ? e.watched_at : max),
        0
      );
      const lastActivityAt = lastWatchedAt || show.added_at;
      items.push({ show, next, watchedCount, totalCount, lastActivityAt });
    }
  }
  return items;
}

/**
 * Every library show with its watch progress and next unwatched (aired) main
 * episode. `next` is null once a show is caught up. Used by the Library list.
 */
export async function getLibraryOverview(): Promise<LibraryEntry[]> {
  const shows = await backend.getShows();
  const out: LibraryEntry[] = [];
  for (const show of shows) {
    if (show.media_type === "movie") {
      const watched = show.watched_at != null || show.status === "completed";
      out.push({
        show,
        next: null,
        watchedCount: watched ? 1 : 0,
        totalCount: 1,
      });
      continue;
    }
    const eps = await backend.getEpisodes(show.id);
    const main = eps.filter((e) => isMainSeason(e.season));
    const aired = main.filter((e) => isReleased(e.air_date));
    const totalCount = main.length;
    const watchedCount = main.filter((e) => e.watched_at != null).length;
    const next = aired.find((e) => e.watched_at == null) ?? null;
    out.push({ show, next, watchedCount, totalCount });
  }
  return out;
}

/**
 * Every watched episode (and watched movie) newest-first for the History tab.
 */
export async function getWatchHistory(): Promise<WatchHistoryItem[]> {
  const shows = await backend.getShows();
  const showById = new Map<number, Show>();
  for (const s of shows) {
    if (s.media_type === "tv") showById.set(s.id, s);
  }

  const items: WatchHistoryItem[] = [];
  const episodes = await backend.allEpisodes();
  for (const e of episodes) {
    if (e.watched_at == null) continue;
    const show = showById.get(e.show_id);
    if (!show) continue;
    items.push({
      media_type: "tv",
      show,
      episode: e,
      watched_at: e.watched_at,
    });
  }

  for (const s of shows) {
    if (s.media_type !== "movie" || s.watched_at == null) continue;
    items.push({
      media_type: "movie",
      show: s,
      episode: null,
      watched_at: s.watched_at,
    });
  }

  items.sort((a, b) => b.watched_at - a.watched_at);
  return items;
}

/**
 * Episodes for tracked (non-dropped) shows that aired in the last week or are
 * still to come, soonest first. The past-week window powers the "Released last
 * week" bucket in the Upcoming screen; the UI groups everything else by date.
 */
export async function getUpcoming(): Promise<
  { show: Show; episode: Episode }[]
> {
  const shows = (await backend.getShows()).filter(
    (s) => s.status !== "dropped" && s.media_type !== "movie"
  );
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const cutoff = startOfToday - 7 * 86_400_000; // include the past week
  const out: { show: Show; episode: Episode }[] = [];
  for (const show of shows) {
    const eps = await backend.getEpisodes(show.id);
    for (const e of eps) {
      if (e.air_date) {
        const t = Date.parse(e.air_date);
        if (!Number.isNaN(t) && t >= cutoff) out.push({ show, episode: e });
      }
    }
  }
  out.sort(
    (a, b) => Date.parse(a.episode.air_date!) - Date.parse(b.episode.air_date!)
  );
  return out;
}

/** Aggregate library-wide stats for the profile screen. */
export async function getProfileStats(): Promise<ProfileStats> {
  const shows = await backend.getShows();
  const episodes = await backend.allEpisodes();

  const showsByStatus: Record<ShowStatus, number> = {
    watching: 0,
    plan: 0,
    paused: 0,
    completed: 0,
    dropped: 0,
  };
  const showById = new Map<number, Show>();
  let memberSince: number | null = null;
  for (const s of shows) {
    showsByStatus[s.status] += 1;
    showById.set(s.id, s);
    if (memberSince == null || s.added_at < memberSince) memberSince = s.added_at;
  }

  let episodesWatched = 0;
  const watchedByShow = new Map<number, number>();
  const seasonTotal = new Map<string, number>();
  const seasonWatched = new Map<string, number>();
  for (const e of episodes) {
    const sk = `${e.show_id}:${e.season}`;
    seasonTotal.set(sk, (seasonTotal.get(sk) ?? 0) + 1);
    if (e.watched_at != null) {
      episodesWatched += 1;
      watchedByShow.set(e.show_id, (watchedByShow.get(e.show_id) ?? 0) + 1);
      seasonWatched.set(sk, (seasonWatched.get(sk) ?? 0) + 1);
    }
  }

  let seasonsCompleted = 0;
  for (const [sk, total] of seasonTotal) {
    const season = Number(sk.split(":")[1]);
    // Don't count specials toward "seasons completed".
    if (!isMainSeason(season)) continue;
    if (total > 0 && seasonWatched.get(sk) === total) seasonsCompleted += 1;
  }

  let topShow: ProfileStats["topShow"] = null;
  for (const [id, watched] of watchedByShow) {
    if (!topShow || watched > topShow.watched) {
      const s = showById.get(id);
      if (s) topShow = { title: s.title, poster_path: s.poster_path, watched };
    }
  }

  // Prefer TV Time's exact imported runtime; fall back to a per-episode estimate.
  const importedRaw = await backend.getSetting(SETTING_TVTIME_RUNTIME_SEC);
  const importedSeconds = importedRaw ? parseInt(importedRaw, 10) : NaN;
  const hasExact = Number.isFinite(importedSeconds) && importedSeconds > 0;

  const totalMinutes = hasExact
    ? Math.round(importedSeconds / 60)
    : episodesWatched * AVG_EPISODE_MINUTES;
  const totalHours = Math.floor(totalMinutes / 60);
  const months = Math.floor(totalHours / (24 * 30));
  const afterMonths = totalHours - months * 24 * 30;
  const days = Math.floor(afterMonths / 24);
  const hours = afterMonths % 24;

  return {
    episodesWatched,
    totalEpisodes: episodes.length,
    seasonsCompleted,
    totalShows: shows.length,
    showsByStatus,
    watchTime: {
      months,
      days,
      hours,
      totalHours,
      totalMinutes,
      estimated: !hasExact,
    },
    topShow,
    memberSince,
  };
}

export async function exportAll(): Promise<ExportBundle> {
  const shows = await backend.getShows();
  const episodes = await backend.allEpisodes();
  return {
    app: "episodic",
    version: 2,
    exported_at: Date.now(),
    shows,
    episodes,
  };
}

export async function importAll(bundle: ExportBundle): Promise<void> {
  if (bundle.app !== "episodic") throw new Error("Not an Episodic backup file");
  for (const show of bundle.shows) await backend.upsertShow(show);
  await backend.upsertEpisodes(bundle.episodes);
  // Restore watched flags explicitly (upsert only touches title/air_date).
  for (const e of bundle.episodes) {
    if (e.watched_at != null) {
      await backend.setEpisodeWatched(e.show_id, e.season, e.number, true);
    }
  }
}

export const clearAll = () => backend.clearAll();

