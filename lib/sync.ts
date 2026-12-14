import type { Session } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import { create } from "zustand";
import {
  setChangeListener,
  syncStore,
  type ChangeKey,
  type RemoteChanges,
} from "./db";
import { kv } from "./kv";
import { supabase } from "./supabase";
import type { Episode, MediaType, Show, ShowStatus } from "./types";

/**
 * Offline-first cloud sync.
 *
 * Local storage (SQLite / localStorage) stays the source of truth for the UI.
 * Every local write is recorded in an outbox (see `setChangeListener` in
 * db.ts). When signed in, sync pushes the outbox to Supabase, then pulls rows
 * other devices changed since the last pull. The server stamps `updated_at`,
 * which is the pull cursor; deletions are soft (`deleted = true`) so they
 * reach other devices. Conflicts resolve last-push-wins per row, and a pull
 * never overwrites a row that still has unpushed local changes.
 *
 * The first sync of an account on a device merges instead: rows only on the
 * device are uploaded, rows in the cloud are downloaded, and an episode
 * watched on either side stays watched.
 */

const OUTBOX_KEY = "episodic.sync.outbox";
const USER_KEY = "episodic.sync.user";
const CURSOR_KEY = "episodic.sync.cursor";

const PAGE = 1000;
const CHUNK = 500;
/** Re-read a short window before the cursor so slow commits aren't missed. */
const OVERLAP_MS = 2 * 60 * 1000;
const DEBOUNCE_MS = 2000;
const POLL_MS = 5 * 60 * 1000;

export type SyncStatus = "off" | "idle" | "syncing" | "error";

interface SyncState {
  session: Session | null;
  status: SyncStatus;
  lastSyncedAt: number | null;
  error: string | null;
  pending: number;
}

export const useSyncStore = create<SyncState>(() => ({
  session: null,
  status: "off",
  lastSyncedAt: null,
  error: null,
  pending: 0,
}));

// ---------------------------------------------------------------------------
// Outbox
// ---------------------------------------------------------------------------

/** Change key → version, so a key re-dirtied mid-push isn't dropped. */
const outbox = new Map<ChangeKey, number>();
let version = 0;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function persistOutbox() {
  useSyncStore.setState({ pending: outbox.size });
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    kv.setItem(OUTBOX_KEY, JSON.stringify([...outbox.keys()])).catch(() => {});
  }, 200);
}

async function loadOutbox() {
  try {
    const raw = await kv.getItem(OUTBOX_KEY);
    const keys: string[] = raw ? JSON.parse(raw) : [];
    for (const k of keys) outbox.set(k, ++version);
  } catch {
    // corrupt outbox: worst case the next full merge re-uploads
  }
  useSyncStore.setState({ pending: outbox.size });
}

function markChanged(keys: ChangeKey[]) {
  for (const k of keys) outbox.set(k, ++version);
  persistOutbox();
  scheduleSync();
}

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

type RemoteShow = Show & { user_id: string; deleted: boolean; updated_at?: string };
type RemoteEpisode = Episode & { user_id: string; deleted: boolean; updated_at?: string };
interface RemoteSetting {
  user_id: string;
  key: string;
  value: string | null;
  deleted: boolean;
  updated_at?: string;
}

function toRemoteShow(uid: string, s: Show): RemoteShow {
  return {
    user_id: uid,
    media_type: s.media_type ?? "tv",
    id: s.id,
    title: s.title,
    poster_path: s.poster_path ?? null,
    overview: s.overview ?? null,
    first_air_date: s.first_air_date ?? null,
    status: s.status,
    added_at: s.added_at,
    source: s.source ?? "manual",
    watched_at: s.watched_at ?? null,
    deleted: false,
  };
}

function showTombstone(uid: string, mediaType: MediaType, id: number): RemoteShow {
  return {
    user_id: uid,
    media_type: mediaType,
    id,
    title: "",
    poster_path: null,
    overview: null,
    first_air_date: null,
    status: "watching" as ShowStatus,
    added_at: 0,
    source: "manual",
    watched_at: null,
    deleted: true,
  };
}

function fromRemoteShow(r: RemoteShow): Show {
  return {
    media_type: r.media_type === "movie" ? "movie" : "tv",
    id: Number(r.id),
    title: r.title,
    poster_path: r.poster_path,
    overview: r.overview,
    first_air_date: r.first_air_date,
    status: r.status,
    added_at: Number(r.added_at),
    source: r.source === "tvtime" ? "tvtime" : "manual",
    watched_at: r.watched_at == null ? null : Number(r.watched_at),
  };
}

function toRemoteEpisode(uid: string, e: Episode): RemoteEpisode {
  return {
    user_id: uid,
    show_id: e.show_id,
    season: e.season,
    number: e.number,
    title: e.title ?? null,
    air_date: e.air_date ?? null,
    watched_at: e.watched_at ?? null,
    still_path: e.still_path ?? null,
    deleted: false,
  };
}

function fromRemoteEpisode(r: RemoteEpisode): Episode {
  return {
    show_id: Number(r.show_id),
    season: r.season,
    number: r.number,
    title: r.title,
    air_date: r.air_date,
    watched_at: r.watched_at == null ? null : Number(r.watched_at),
    still_path: r.still_path ?? null,
  };
}

const epId = (e: { show_id: number; season: number; number: number }) =>
  `${e.show_id}:${e.season}:${e.number}`;
const showId = (s: { media_type?: MediaType; id: number }) =>
  `${s.media_type ?? "tv"}:${s.id}`;

// ---------------------------------------------------------------------------
// Supabase helpers
// ---------------------------------------------------------------------------

function client() {
  if (!supabase) throw new Error("Cloud sync is not configured");
  return supabase;
}

async function upsertChunks(
  table: "shows" | "episodes" | "settings",
  rows: object[],
  onConflict: string
) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await client()
      .from(table)
      .upsert(rows.slice(i, i + CHUNK), { onConflict });
    if (error) throw new Error(`Sync upload failed: ${error.message}`);
  }
}

async function fetchAll<T extends { updated_at?: string }>(
  table: "shows" | "episodes" | "settings",
  uid: string,
  since: string | null
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = client().from(table).select("*").eq("user_id", uid);
    if (since) q = q.gt("updated_at", since);
    const { data, error } = await q
      .order("updated_at", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Sync download failed: ${error.message}`);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

function maxUpdated(...lists: { updated_at?: string }[][]): string | null {
  let best: string | null = null;
  let bestMs = -Infinity;
  for (const list of lists) {
    for (const r of list) {
      if (!r.updated_at) continue;
      const ms = Date.parse(r.updated_at);
      if (ms > bestMs) {
        bestMs = ms;
        best = r.updated_at;
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Push
// ---------------------------------------------------------------------------

async function push(uid: string): Promise<void> {
  const snapshot = [...outbox.entries()];
  if (snapshot.length === 0) return;
  const keys = new Set(snapshot.map(([k]) => k));

  const shows: RemoteShow[] = [];
  const episodes = new Map<string, RemoteEpisode>();
  const settings: RemoteSetting[] = [];
  const removedTvShows: number[] = [];

  if (keys.has("all")) {
    // "Clear all data" (or a full replace): retire every cloud row, then
    // upload whatever the device holds now.
    for (const table of ["shows", "episodes", "settings"] as const) {
      const { error } = await client()
        .from(table)
        .update({ deleted: true })
        .eq("user_id", uid)
        .eq("deleted", false);
      if (error) throw new Error(`Sync upload failed: ${error.message}`);
    }
    for (const s of await syncStore.getShows()) shows.push(toRemoteShow(uid, s));
    for (const e of await syncStore.allEpisodes())
      episodes.set(epId(e), toRemoteEpisode(uid, e));
    for (const [key, value] of Object.entries(await syncStore.getAllSettings()))
      settings.push({ user_id: uid, key, value, deleted: false });
  } else {
    const epCache = new Map<number, Episode[]>();
    const epsOf = async (sid: number) => {
      let list = epCache.get(sid);
      if (!list) {
        list = await syncStore.getEpisodes(sid);
        epCache.set(sid, list);
      }
      return list;
    };

    for (const key of keys) {
      const [kind, ...rest] = key.split(":");
      if (kind === "show") {
        const mediaType = rest[0] === "movie" ? "movie" : "tv";
        const id = Number(rest[1]);
        const s = await syncStore.getShow(id, mediaType);
        if (s) shows.push(toRemoteShow(uid, s));
        else {
          shows.push(showTombstone(uid, mediaType, id));
          if (mediaType === "tv") removedTvShows.push(id);
        }
      } else if (kind === "ep") {
        const [sid, season, num] = rest.map(Number);
        const e = (await epsOf(sid)).find(
          (x) => x.season === season && x.number === num
        );
        if (e) episodes.set(epId(e), toRemoteEpisode(uid, e));
      } else if (kind === "season") {
        const [sid, season] = rest.map(Number);
        for (const e of await epsOf(sid))
          if (e.season === season) episodes.set(epId(e), toRemoteEpisode(uid, e));
      } else if (kind === "eps") {
        for (const e of await epsOf(Number(rest[0])))
          episodes.set(epId(e), toRemoteEpisode(uid, e));
      } else if (kind === "setting") {
        const k = rest.join(":");
        const value = await syncStore.getSetting(k);
        settings.push({ user_id: uid, key: k, value, deleted: value == null });
      }
    }

    // A removed show takes its episodes with it.
    for (const sid of removedTvShows) {
      const { error } = await client()
        .from("episodes")
        .update({ deleted: true })
        .eq("user_id", uid)
        .eq("show_id", sid)
        .eq("deleted", false);
      if (error) throw new Error(`Sync upload failed: ${error.message}`);
    }
  }

  await upsertChunks("shows", shows, "user_id,media_type,id");
  await upsertChunks("episodes", [...episodes.values()], "user_id,show_id,season,number");
  await upsertChunks("settings", settings, "user_id,key");

  for (const [k, v] of snapshot) if (outbox.get(k) === v) outbox.delete(k);
  persistOutbox();
}

// ---------------------------------------------------------------------------
// Pull
// ---------------------------------------------------------------------------

function pendingShow(mediaType: MediaType, id: number) {
  return outbox.has("all") || outbox.has(`show:${mediaType}:${id}`);
}

function pendingEpisode(e: { show_id: number; season: number; number: number }) {
  return (
    outbox.has("all") ||
    outbox.has(`show:tv:${e.show_id}`) ||
    outbox.has(`eps:${e.show_id}`) ||
    outbox.has(`season:${e.show_id}:${e.season}`) ||
    outbox.has(`ep:${e.show_id}:${e.season}:${e.number}`)
  );
}

function pendingSetting(key: string) {
  return outbox.has("all") || outbox.has(`setting:${key}`);
}

function isEmpty(c: RemoteChanges) {
  return (
    c.shows.length === 0 &&
    c.deletedShows.length === 0 &&
    c.episodes.length === 0 &&
    c.deletedEpisodes.length === 0 &&
    Object.keys(c.settings).length === 0
  );
}

/** Returns true when anything changed locally. */
async function pull(uid: string): Promise<boolean> {
  const cursor = await kv.getItem(CURSOR_KEY);
  const since = cursor
    ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString()
    : null;

  const [rShows, rEps, rSettings] = await Promise.all([
    fetchAll<RemoteShow>("shows", uid, since),
    fetchAll<RemoteEpisode>("episodes", uid, since),
    fetchAll<RemoteSetting>("settings", uid, since),
  ]);

  const changes: RemoteChanges = {
    shows: [],
    deletedShows: [],
    episodes: [],
    deletedEpisodes: [],
    settings: {},
  };
  for (const r of rShows) {
    const mt: MediaType = r.media_type === "movie" ? "movie" : "tv";
    if (pendingShow(mt, Number(r.id))) continue;
    if (r.deleted) changes.deletedShows.push({ id: Number(r.id), media_type: mt });
    else changes.shows.push(fromRemoteShow(r));
  }
  for (const r of rEps) {
    const e = fromRemoteEpisode(r);
    if (pendingEpisode(e)) continue;
    if (r.deleted) changes.deletedEpisodes.push(e);
    else changes.episodes.push(e);
  }
  for (const r of rSettings) {
    if (r.deleted || r.value == null || pendingSetting(r.key)) continue;
    changes.settings[r.key] = r.value;
  }

  // Skip rows that already match local state, so the overlap window and our
  // own echoed pushes don't trigger needless refreshes.
  const filtered = await dropUnchanged(changes);
  if (!isEmpty(filtered)) await syncStore.applyRemote(filtered);

  const next = maxUpdated(rShows, rEps, rSettings);
  if (next && (!cursor || Date.parse(next) > Date.parse(cursor))) {
    await kv.setItem(CURSOR_KEY, next);
  }
  return !isEmpty(filtered);
}

async function dropUnchanged(c: RemoteChanges): Promise<RemoteChanges> {
  if (isEmpty(c)) return c;
  const localShows = new Map(
    (await syncStore.getShows()).map((s) => [showId(s), s])
  );
  const localEps = new Map(
    (await syncStore.allEpisodes()).map((e) => [epId(e), e])
  );
  const localSettings = await syncStore.getAllSettings();
  const same = (a: object, b: object) =>
    Object.entries(a).every(
      ([k, v]) => ((b as Record<string, unknown>)[k] ?? null) === (v ?? null)
    );
  return {
    shows: c.shows.filter((s) => {
      const l = localShows.get(showId(s));
      return !l || !same(s, l);
    }),
    deletedShows: c.deletedShows.filter((s) => localShows.has(showId(s))),
    episodes: c.episodes.filter((e) => {
      const l = localEps.get(epId(e));
      return !l || !same(e, l);
    }),
    deletedEpisodes: c.deletedEpisodes.filter((e) => localEps.has(epId(e))),
    settings: Object.fromEntries(
      Object.entries(c.settings).filter(([k, v]) => localSettings[k] !== v)
    ),
  };
}

// ---------------------------------------------------------------------------
// First sync for an account on this device: merge both sides
// ---------------------------------------------------------------------------

async function firstMerge(uid: string): Promise<boolean> {
  const [rShows, rEps, rSettings] = await Promise.all([
    fetchAll<RemoteShow>("shows", uid, null),
    fetchAll<RemoteEpisode>("episodes", uid, null),
    fetchAll<RemoteSetting>("settings", uid, null),
  ]);
  const remoteShows = new Map(
    rShows.filter((r) => !r.deleted).map((r) => [showId(r), fromRemoteShow(r)])
  );
  const remoteEps = new Map(
    rEps.filter((r) => !r.deleted).map((r) => [epId(r), fromRemoteEpisode(r)])
  );
  const remoteSettings: Record<string, string> = {};
  for (const r of rSettings)
    if (!r.deleted && r.value != null) remoteSettings[r.key] = r.value;

  const localShows = await syncStore.getShows();
  const localEps = await syncStore.allEpisodes();
  const localSettings = await syncStore.getAllSettings();

  const toPush: ChangeKey[] = [];
  const keepLocalEp = new Set<string>();

  for (const s of localShows) {
    if (!remoteShows.has(showId(s))) toPush.push(`show:${s.media_type}:${s.id}`);
  }
  const remoteShowsWithEps = new Set([...remoteEps.values()].map((e) => e.show_id));
  const wholeShows = new Set<number>();
  for (const e of localEps) {
    const r = remoteEps.get(epId(e));
    if (!r) {
      if (!remoteShowsWithEps.has(e.show_id)) wholeShows.add(e.show_id);
      else toPush.push(`ep:${e.show_id}:${e.season}:${e.number}`);
    } else if (e.watched_at != null && r.watched_at == null) {
      // Watched here but not in the cloud: watched wins.
      keepLocalEp.add(epId(e));
      toPush.push(`ep:${e.show_id}:${e.season}:${e.number}`);
    }
  }
  for (const sid of wholeShows) toPush.push(`eps:${sid}`);
  for (const k of Object.keys(localSettings)) {
    if (!(k in remoteSettings)) toPush.push(`setting:${k}`);
  }

  const changes = await dropUnchanged({
    shows: [...remoteShows.values()],
    deletedShows: [],
    episodes: [...remoteEps.values()].filter((e) => !keepLocalEp.has(epId(e))),
    deletedEpisodes: [],
    settings: remoteSettings,
  });
  if (!isEmpty(changes)) await syncStore.applyRemote(changes);

  // Only local-only rows go up; anything previously queued is covered.
  outbox.clear();
  for (const k of toPush) outbox.set(k, ++version);
  persistOutbox();

  const cursor = maxUpdated(rShows, rEps, rSettings);
  if (cursor) await kv.setItem(CURSOR_KEY, cursor);
  else await kv.removeItem(CURSOR_KEY);
  await kv.setItem(USER_KEY, uid);

  await push(uid);
  return !isEmpty(changes);
}

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------

let running: Promise<void> | null = null;
let rerun = false;
let debounce: ReturnType<typeof setTimeout> | null = null;
let onRemoteChange: (() => void) | null = null;

function scheduleSync() {
  if (!useSyncStore.getState().session) return;
  if (debounce) clearTimeout(debounce);
  debounce = setTimeout(() => {
    debounce = null;
    syncNow();
  }, DEBOUNCE_MS);
}

/** Push local changes and pull remote ones. Safe to call any time. */
export function syncNow(): Promise<void> {
  const uid = useSyncStore.getState().session?.user.id;
  if (!supabase || !uid) return Promise.resolve();
  if (running) {
    rerun = true;
    return running;
  }
  running = (async () => {
    useSyncStore.setState({ status: "syncing", error: null });
    try {
      const lastUser = await kv.getItem(USER_KEY);
      let changed: boolean;
      if (lastUser !== uid) {
        changed = await firstMerge(uid);
      } else {
        await push(uid);
        changed = await pull(uid);
      }
      useSyncStore.setState({ status: "idle", lastSyncedAt: Date.now() });
      if (changed) onRemoteChange?.();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      console.warn("Sync failed", e);
      useSyncStore.setState({ status: "error", error: message });
    }
  })().finally(() => {
    running = null;
    if (rerun) {
      rerun = false;
      syncNow();
    }
  });
  return running;
}

let started = false;

/**
 * Start tracking local changes and syncing whenever signed in. Call once,
 * after the local database is ready. `onChange` runs when pulled data changed
 * local rows, so the UI can refresh.
 */
export async function startSync(onChange: () => void): Promise<void> {
  onRemoteChange = onChange;
  if (started) return;
  started = true;

  if (!supabase) {
    // Local-only build: nothing to sync, so just stop buffering changes.
    setChangeListener(() => {});
    return;
  }
  await loadOutbox();
  setChangeListener(markChanged);

  const { data } = await supabase.auth.getSession();
  useSyncStore.setState({
    session: data.session,
    status: data.session ? "idle" : "off",
  });

  supabase.auth.onAuthStateChange((event, session) => {
    useSyncStore.setState({
      session,
      status: session ? useSyncStore.getState().status : "off",
      ...(session ? {} : { error: null, lastSyncedAt: null }),
    });
    if (session && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
      // Defer: supabase-js warns against awaiting its calls inside this callback.
      setTimeout(() => syncNow(), 0);
    }
  });

  if (data.session) syncNow();

  AppState.addEventListener("change", (state) => {
    if (state === "active") syncNow();
  });
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.addEventListener("online", () => syncNow());
  }
  setInterval(() => {
    if (AppState.currentState === "active") syncNow();
  }, POLL_MS);
}
