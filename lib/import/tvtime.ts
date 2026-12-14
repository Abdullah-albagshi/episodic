import {
  SETTING_TVTIME_RUNTIME_SEC,
  setMovieWatched,
  setSetting,
  setShowStatus,
  syncShowCompletion,
  upsertEpisodes,
  upsertShow,
} from "../db";
import {
  findEpisodeByTvdbId,
  findShowByTvdbId,
  getAllEpisodes,
  getMovieDetail,
  getShowDetail,
  searchMovies,
  searchShows,
  type TmdbSearchResult,
} from "../tmdb";
import type { Episode, Show, ShowStatus } from "../types";

/**
 * TV Time GDPR export importer.
 *
 * The official export is `tracking-prod-records-v2.csv`. Its real shape is a
 * flat log keyed by a `key` column:
 *   - `watch-episode-...` rows  = one watched episode (series_name + season/episode)
 *   - `user-series-...` rows    = a followed show (status flags + most-recent progress)
 *   - `tracking-stats` / other  = ignored
 *
 * We drive parsing off the `key` prefix. If a future/older export lacks a `key`
 * column we fall back to a generic "any row with a name + numeric season/episode
 * is a watched episode" heuristic so the importer stays tolerant.
 */

export interface ParsedEpisode {
  season: number;
  number: number;
  /** When the episode was marked watched (from `created_at`), if known. */
  watchedAt: number | null;
  /** TheTVDB episode id (`ep_id`), used to find the episode on TMDB when
   * TV Time's season/episode numbers don't line up with TMDB's. */
  tvdbId?: number | null;
}

export interface ParsedShow {
  name: string;
  /** TheTVDB series id from the export, used to match TMDB precisely. */
  tvdbId: number | null;
  status: ShowStatus;
  /** Explicitly-watched episodes (from `watch-episode` rows). */
  episodes: ParsedEpisode[];
  /** Fallback: latest watched episode, used only when no explicit rows exist.
   * `watchedAt` (epoch ms) comes from the blob's `watch_date` when present. */
  progress?: {
    season: number;
    number: number;
    watchedAt: number | null;
    tvdbId?: number | null;
  };
  /** Authoritative "episodes seen" from user_tv_show_data.csv, when available. */
  expectedSeen?: number;
  /** When the show was first followed/added (epoch ms), used for `added_at`. */
  followedAt?: number | null;
  /** False when the user had unfollowed the show in TV Time. */
  followed?: boolean;
}

/**
 * The pieces of a TV Time GDPR export we can use. Only `tracking` is required;
 * the others (when supplied) improve status detection and validation.
 */
export interface TvTimeFiles {
  /** tracking-prod-records-v2.csv — the watch log (required). */
  tracking: string;
  /**
   * tracking-prod-records.csv (v1) — movie watch/follow log. Kept even when
   * v2 is used for shows, because movies live in the v1 file.
   */
  trackingMovies?: string;
  /** user_tv_show_data.csv — per-show `nb_episodes_seen` + follow flags. */
  userShowData?: string;
  /** followed_tv_show.csv — active/archived status per show. */
  followed?: string;
  /** user_show_special_status.csv — e.g. for_later → plan. */
  specialStatus?: string;
  /** user_statistics.csv — aggregate totals when tracking-stats is missing. */
  userStatistics?: string;
}

/** One row of user_tv_show_data.csv. */
export interface UserShowDatum {
  tvdbId: number | null;
  name: string;
  seen: number;
  isFollowed: boolean;
}

/** One row of followed_tv_show.csv. */
export interface FollowedDatum {
  tvdbId: number | null;
  name: string;
  active: boolean;
  archived: boolean;
  /** When the show was first followed (epoch ms), if the export provides it. */
  followedAt: number | null;
}

/** One row of user_show_special_status.csv. */
export interface SpecialStatusDatum {
  tvdbId: number | null;
  name: string;
  /** Raw TV Time status string, e.g. "for_later". */
  status: string;
}

/** Safe CSV basenames we pull from a GDPR ZIP (everything else is ignored). */
const SAFE_ZIP_FILES = new Set([
  "tracking-prod-records-v2.csv",
  "tracking-prod-records.csv",
  "followed_tv_show.csv",
  "user_tv_show_data.csv",
  "user_show_special_status.csv",
  "user_statistics.csv",
]);

export interface ImportProgress {
  current: number;
  total: number;
  label: string;
}

/** A show that couldn't be auto-matched — kept so the UI can rematch it. */
export interface UnmatchedShow {
  name: string;
  entry: ParsedShow;
}

/** A movie that couldn't be auto-matched. */
export interface UnmatchedMovie {
  name: string;
  entry: ParsedMovie;
}

export interface MatchedShow {
  name: string;
  matchedTitle: string;
  /** Episodes actually marked watched on the matched TMDB show. */
  watched: number;
  /** Episodes the export said were watched (for validation). */
  expected: number;
}

export interface MatchedMovie {
  name: string;
  matchedTitle: string;
  watched: boolean;
}

export interface ImportSummary {
  matched: MatchedShow[];
  unmatched: UnmatchedShow[];
  failed: { name: string; error: string }[];
  moviesMatched: MatchedMovie[];
  moviesUnmatched: UnmatchedMovie[];
  /** Total real watch time from the export's `tracking-stats` row, if present. */
  totalRuntimeSeconds: number | null;
  /** Episodes TV Time recorded as watched (`ep_watch_count`), for validation. */
  episodeWatchCount: number | null;
  /** True when the user aborted mid-import; partial results are still returned. */
  cancelled?: boolean;
}

export interface ParsedMovie {
  name: string;
  watched: boolean;
  status: ShowStatus;
  watchedAt: number | null;
  releaseYear: number | null;
}

export interface ImportOptions {
  onProgress?: (p: ImportProgress) => void;
  /** Abort mid-import; already-written items stay in the DB. */
  signal?: AbortSignal;
  /**
   * Resolve TMDB matches without writing anything. Useful as a preview before
   * a full import. Episode lists are not fetched in dry-run.
   */
  dryRun?: boolean;
  /** Parallel TMDB lookups (default 4). */
  concurrency?: number;
}

/** Dry-run preview of what an import would do. */
export interface ImportPreview {
  shows: {
    name: string;
    matchTitle: string | null;
    tmdbId: number | null;
    episodeCount: number;
    status: ShowStatus;
  }[];
  movies: {
    name: string;
    matchTitle: string | null;
    tmdbId: number | null;
    watched: boolean;
  }[];
  totalRuntimeSeconds: number | null;
  episodeWatchCount: number | null;
}

/** Aggregate figures TV Time stores in the single `tracking-stats` row. */
export interface TvTimeStats {
  totalRuntimeSeconds: number | null;
  episodeWatchCount: number | null;
}

// --- CSV parsing (RFC-4180-ish: quotes, escaped quotes, newlines in fields) ---

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;

  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== "") rows.push(row);
  }
  return rows;
}

function findColumn(
  headers: string[],
  keywords: string[],
  exact = false
): number {
  const norm = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  for (const kw of keywords) {
    const idx = norm.findIndex((h) => (exact ? h === kw : h.includes(kw)));
    if (idx !== -1) return idx;
  }
  return -1;
}

function toInt(value: string | undefined): number | null {
  if (value == null) return null;
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? null : n;
}

/** Parse a TV Time timestamp ("YYYY-MM-DD HH:MM:SS", UTC) into epoch ms. */
function parseDate(value: string | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Space-separated timestamps are UTC; normalize to ISO so they parse as UTC
  // instead of the device's local zone.
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
}

/**
 * Parse a TV Time timestamp into epoch ms, tolerating either the usual
 * "YYYY-MM-DD HH:MM:SS" UTC string or a raw epoch number. Epoch units are
 * disambiguated by magnitude (seconds / milliseconds / microseconds), matching
 * how TV Time renders values like `watch_date` as Go float64s.
 */
function parseTimestamp(value: string | undefined): number | null {
  const asDate = parseDate(value);
  if (asDate != null) return asDate;
  const n = parseScientific(value);
  if (n == null || n <= 0) return null;
  if (n >= 1e15) return Math.round(n / 1000); // microseconds
  if (n >= 1e12) return Math.round(n); // milliseconds
  if (n >= 1e9) return Math.round(n * 1000); // seconds
  return null;
}

/**
 * Parse a numeric token that may be printed in scientific notation. TV Time
 * stores several fields as Go float64s, so ids/timestamps come through like
 * "9.061384e+06" (= 9061384) or "1.652128521883752e+15". Returns null for
 * blank/non-finite values.
 */
function parseScientific(token: string | undefined): number | null {
  if (token == null) return null;
  const t = token.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * The `gsi` column on `watch-episode` rows encodes the watch time as
 * "watch-episode-<unix_seconds>" (e.g. watch-episode-1779114564). Convert the
 * trailing 10+ digit seconds timestamp to epoch ms. Requiring 10+ digits avoids
 * mistaking a shorter episode id for a timestamp.
 */
function parseGsiWatchDate(value: string | undefined): number | null {
  if (!value) return null;
  const m = /watch-episode-(\d{10,})/.exec(value);
  if (!m) return null;
  const secs = Number(m[1]);
  return Number.isFinite(secs) ? secs * 1000 : null;
}

/**
 * Extract most-recent progress from TV Time's Go-map blob in
 * `most_recent_ep_watched`, e.g.
 *   map[ep_id:9.061384e+06 ep_no:5 s_no:1 uuid:... watch_date:1.652128521883752e+15]
 * `watch_date` is epoch microseconds (usually scientific notation); we convert
 * it to epoch ms so the progress fallback carries a real watch time.
 */
function parseProgress(value: string | undefined): {
  season: number;
  number: number;
  watchedAt: number | null;
  tvdbId: number | null;
} | null {
  if (!value) return null;
  const s = /s_no:(\d+)/.exec(value);
  const e = /ep_no:(\d+)/.exec(value);
  if (!s || !e) return null;
  const wd = /watch_date:([0-9eE.+\-]+)/.exec(value);
  const micros = wd ? parseScientific(wd[1]) : null;
  const watchedAt = micros != null ? Math.round(micros / 1000) : null;
  const id = /ep_id:([0-9eE.+\-]+)/.exec(value);
  const epId = id ? parseScientific(id[1]) : null;
  return {
    season: Number(s[1]),
    number: Number(e[1]),
    watchedAt,
    tvdbId: epId != null && epId > 0 ? Math.round(epId) : null,
  };
}

export function parseTvTimeCsv(text: string): ParsedShow[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];

  const headers = rows[0];
  const nameIdx = findColumn(headers, [
    "seriesname",
    "showname",
    "title",
    "series",
    "show",
  ]);
  if (nameIdx === -1) {
    throw new Error(
      "Could not recognize this CSV as a TV Time export (no series name column)."
    );
  }

  const keyIdx = findColumn(headers, ["key"], true);
  const seasonIdx = findColumn(headers, ["seasonnumber"]);
  const episodeIdx = findColumn(headers, ["episodenumber"]);
  const sNoIdx = findColumn(headers, ["sno"], true);
  const epNoIdx = findColumn(headers, ["epno"], true);
  const sIdIdx = findColumn(headers, ["sid"], true); // TheTVDB series id
  const epIdIdx = findColumn(headers, ["epid", "episodeid"], true); // TheTVDB episode id
  const createdIdx = findColumn(headers, ["createdat"]);
  const updatedIdx = findColumn(headers, ["updatedat"]);
  const gsiIdx = findColumn(headers, ["gsi"], true);
  const recentIdx = findColumn(headers, ["mostrecentepwatched"]);
  const forLaterIdx = findColumn(headers, ["isforlater"]);
  const archivedIdx = findColumn(headers, ["isarchived"]);
  const followedIdx = findColumn(headers, ["isfollowed"]);

  // Shows are keyed by TheTVDB id when the export has one, so two different
  // shows sharing a title (e.g. a reboot) stay separate. Name is the fallback.
  const showKey = (name: string, tvdbId: number | null) =>
    tvdbId != null ? `id:${tvdbId}` : `name:${name.toLowerCase()}`;

  // show key -> "season:number" -> episode (latest watch wins on rewatches)
  const watchedByShow = new Map<string, Map<string, ParsedEpisode>>();
  const nameByShow = new Map<string, string>();
  const tvdbByShow = new Map<string, number | null>();
  const info = new Map<
    string,
    {
      status: ShowStatus;
      progress: ParsedShow["progress"] | null;
      /** When the show was first followed (from the user-series row). */
      followedAt: number | null;
      followed: boolean;
    }
  >();

  const addWatched = (key: string, ep: ParsedEpisode) => {
    let eps = watchedByShow.get(key);
    if (!eps) {
      eps = new Map();
      watchedByShow.set(key, eps);
    }
    const k = `${ep.season}:${ep.number}`;
    const prev = eps.get(k);
    if (
      !prev ||
      prev.watchedAt == null ||
      (ep.watchedAt != null && ep.watchedAt > prev.watchedAt)
    ) {
      eps.set(k, { ...ep, tvdbId: ep.tvdbId ?? prev?.tvdbId ?? null });
    }
  };

  const isTrue = (v: string | undefined) =>
    (v ?? "").trim().toLowerCase() === "true";

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const name = (cols[nameIdx] ?? "").trim();
    if (!name) continue;

    const key = keyIdx >= 0 ? cols[keyIdx] ?? "" : "";

    const season = toInt(cols[seasonIdx]) ?? toInt(cols[sNoIdx]);
    const number = toInt(cols[episodeIdx]) ?? toInt(cols[epNoIdx]);
    const tvdbId = sIdIdx >= 0 ? toInt(cols[sIdIdx]) : null;
    const sk = showKey(name, tvdbId);
    if (!nameByShow.has(sk)) nameByShow.set(sk, name);
    if (!tvdbByShow.has(sk)) tvdbByShow.set(sk, tvdbId);
    // Prefer the explicit created_at; fall back to the gsi-encoded watch time
    // (watch-episode-<unix_seconds>), then updated_at.
    const watchedAt =
      parseDate(cols[createdIdx]) ??
      parseGsiWatchDate(gsiIdx >= 0 ? cols[gsiIdx] : undefined) ??
      parseDate(cols[updatedIdx]);
    const epTvdbId = epIdIdx >= 0 ? toInt(cols[epIdIdx]) : null;

    if (keyIdx >= 0) {
      if (key.startsWith("watch-episode")) {
        if (season != null && number != null)
          addWatched(sk, { season, number, watchedAt, tvdbId: epTvdbId });
      } else if (key.startsWith("user-series")) {
        let status: ShowStatus = "watching";
        if (isTrue(cols[forLaterIdx])) status = "plan";
        else if (isTrue(cols[archivedIdx])) status = "completed";
        const followedRaw = followedIdx >= 0 ? cols[followedIdx] ?? "" : "";
        // The user-series row's created_at is when the show was first followed.
        info.set(sk, {
          status,
          progress: parseProgress(cols[recentIdx]),
          followedAt: parseTimestamp(cols[createdIdx]),
          followed: followedRaw.trim() === "" ? true : isTrue(followedRaw),
        });
      }
      // other key types (tracking-stats, movies, etc.) are ignored
    } else if (season != null && number != null) {
      // Generic fallback for exports without a `key` column.
      addWatched(sk, { season, number, watchedAt, tvdbId: epTvdbId });
    }
  }

  const keys = new Set<string>([...watchedByShow.keys(), ...info.keys()]);
  const result: ParsedShow[] = [];
  for (const sk of keys) {
    const watched = watchedByShow.get(sk);
    const meta = info.get(sk);
    result.push({
      name: nameByShow.get(sk) ?? sk,
      tvdbId: tvdbByShow.get(sk) ?? null,
      status: meta?.status ?? "watching",
      episodes: watched ? [...watched.values()] : [],
      progress: !watched && meta?.progress ? meta.progress : undefined,
      followedAt: meta?.followedAt ?? null,
      followed: meta?.followed ?? true,
    });
  }
  return result;
}

/**
 * Read the single `tracking-stats` row, which carries TV Time's own aggregate
 * totals — notably `total_series_runtime` (seconds), the exact watch time the
 * app displayed. This is far more accurate than estimating per-episode.
 */
export function parseTvTimeStats(text: string): TvTimeStats | null {
  const rows = parseCsv(text);
  if (rows.length < 2) return null;
  const headers = rows[0];
  const keyIdx = findColumn(headers, ["key"], true);
  if (keyIdx === -1) return null;
  const runtimeIdx = findColumn(headers, ["totalseriesruntime"]);
  const epCountIdx = findColumn(headers, ["epwatchcount"]);
  for (let r = 1; r < rows.length; r++) {
    if ((rows[r][keyIdx] ?? "") === "tracking-stats") {
      return {
        totalRuntimeSeconds: runtimeIdx >= 0 ? toInt(rows[r][runtimeIdx]) : null,
        episodeWatchCount: epCountIdx >= 0 ? toInt(rows[r][epCountIdx]) : null,
      };
    }
  }
  return null;
}

const truthy = (v: string | undefined) => {
  const s = (v ?? "").trim().toLowerCase();
  return s === "1" || s === "true";
};

/**
 * Parse user_tv_show_data.csv: authoritative per-show `nb_episodes_seen` plus
 * follow flags, keyed by TheTVDB `tv_show_id`.
 */
export function parseUserShowData(text: string): UserShowDatum[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const h = rows[0];
  const nameIdx = findColumn(h, ["tvshowname", "seriesname", "showname", "title"]);
  const idIdx = findColumn(h, ["tvshowid", "showid", "seriesid"]);
  const seenIdx = findColumn(h, ["nbepisodesseen", "episodesseen"]);
  const followedIdx = findColumn(h, ["isfollowed"]);
  if (nameIdx === -1 && idIdx === -1) return [];
  const out: UserShowDatum[] = [];
  for (let r = 1; r < rows.length; r++) {
    const c = rows[r];
    const name = (c[nameIdx] ?? "").trim();
    const tvdbId = idIdx >= 0 ? toInt(c[idIdx]) : null;
    if (!name && tvdbId == null) continue;
    out.push({
      tvdbId,
      name,
      seen: (seenIdx >= 0 ? toInt(c[seenIdx]) : null) ?? 0,
      isFollowed: followedIdx >= 0 ? truthy(c[followedIdx]) : true,
    });
  }
  return out;
}

/**
 * Parse followed_tv_show.csv: `active` / `archived` flags per show, used for
 * more reliable status than the flags on the tracking log's `user-series` rows.
 */
export function parseFollowedShows(text: string): FollowedDatum[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const h = rows[0];
  const nameIdx = findColumn(h, ["tvshowname", "seriesname", "showname", "title"]);
  const idIdx = findColumn(h, ["tvshowid", "showid", "seriesid"]);
  const activeIdx = findColumn(h, ["active"], true);
  const archivedIdx = findColumn(h, ["archived"], true);
  const followedAtIdx = findColumn(h, ["followedat", "createdat"]);
  if (nameIdx === -1 && idIdx === -1) return [];
  const out: FollowedDatum[] = [];
  for (let r = 1; r < rows.length; r++) {
    const c = rows[r];
    const name = (c[nameIdx] ?? "").trim();
    const tvdbId = idIdx >= 0 ? toInt(c[idIdx]) : null;
    if (!name && tvdbId == null) continue;
    out.push({
      tvdbId,
      name,
      active: activeIdx >= 0 ? truthy(c[activeIdx]) : true,
      archived: archivedIdx >= 0 ? truthy(c[archivedIdx]) : false,
      followedAt: followedAtIdx >= 0 ? parseTimestamp(c[followedAtIdx]) : null,
    });
  }
  return out;
}

/**
 * Parse user_show_special_status.csv. The useful value for Episodic is
 * `for_later`, which maps to plan-to-watch.
 */
export function parseSpecialStatus(text: string): SpecialStatusDatum[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const h = rows[0];
  const nameIdx = findColumn(h, ["tvshowname", "seriesname", "showname", "title"]);
  const idIdx = findColumn(h, ["tvshowid", "showid", "seriesid"]);
  const statusIdx = findColumn(h, ["status"], true);
  if ((nameIdx === -1 && idIdx === -1) || statusIdx === -1) return [];
  const out: SpecialStatusDatum[] = [];
  for (let r = 1; r < rows.length; r++) {
    const c = rows[r];
    const name = (c[nameIdx] ?? "").trim();
    const tvdbId = idIdx >= 0 ? toInt(c[idIdx]) : null;
    const status = (c[statusIdx] ?? "").trim().toLowerCase();
    if ((!name && tvdbId == null) || !status) continue;
    out.push({ tvdbId, name, status });
  }
  return out;
}

/**
 * Parse user_statistics.csv for aggregate totals used when the tracking log
 * has no `tracking-stats` row. `time_spent` is treated as seconds.
 */
export function parseUserStatistics(text: string): TvTimeStats | null {
  const rows = parseCsv(text);
  if (rows.length < 2) return null;
  const h = rows[0];
  const epIdx = findColumn(h, ["nbepisodeswatched", "episodeswatched"]);
  const timeIdx = findColumn(h, ["timespent"]);
  if (epIdx === -1 && timeIdx === -1) return null;
  // Prefer the first data row that has at least one usable value.
  for (let r = 1; r < rows.length; r++) {
    const c = rows[r];
    const episodeWatchCount = epIdx >= 0 ? toInt(c[epIdx]) : null;
    const totalRuntimeSeconds = timeIdx >= 0 ? toInt(c[timeIdx]) : null;
    if (episodeWatchCount != null || totalRuntimeSeconds != null) {
      return { episodeWatchCount, totalRuntimeSeconds };
    }
  }
  return null;
}

/** Basename of a path, lowercased (ZIP entries may include folders). */
function csvBasename(path: string): string {
  const parts = path.replace(/\\/g, "/").split("/");
  return (parts[parts.length - 1] ?? path).toLowerCase();
}

/**
 * Map named CSV texts (from a ZIP or multi-file picker) onto TvTimeFiles.
 * Throws if no tracking log is present.
 */
export function collectTvTimeFiles(
  entries: { name: string; text: string }[]
): TvTimeFiles {
  let tracking: string | undefined;
  let trackingV1: string | undefined;
  let userShowData: string | undefined;
  let followed: string | undefined;
  let specialStatus: string | undefined;
  let userStatistics: string | undefined;
  const unclassified: string[] = [];

  for (const entry of entries) {
    const name = csvBasename(entry.name);
    const text = entry.text;
    if (name.includes("records-v2")) tracking = text;
    else if (name.includes("tracking-prod-records")) trackingV1 = text;
    else if (name.includes("user_tv_show_data")) userShowData = text;
    else if (name.includes("followed_tv_show")) followed = text;
    else if (name.includes("user_show_special_status")) specialStatus = text;
    else if (name.includes("user_statistics")) userStatistics = text;
    else if (name.endsWith(".csv")) unclassified.push(text);
  }

  if (!tracking) tracking = trackingV1;
  if (!tracking && unclassified.length === 1) tracking = unclassified[0];

  if (!tracking) {
    throw new Error(
      "Couldn't find tracking-prod-records-v2.csv in the selected export."
    );
  }
  return {
    tracking,
    trackingMovies: trackingV1,
    userShowData,
    followed,
    specialStatus,
    userStatistics,
  };
}

/**
 * Read a TV Time GDPR ZIP and return only the safe CSVs we import.
 * Sensitive auth/device/identity files are never loaded into memory as text.
 */
export async function collectTvTimeFilesFromZip(
  data: ArrayBuffer
): Promise<TvTimeFiles> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(data);
  const entries: { name: string; text: string }[] = [];

  for (const [path, file] of Object.entries(zip.files)) {
    if (file.dir) continue;
    const base = csvBasename(path);
    if (!base.endsWith(".csv") || !SAFE_ZIP_FILES.has(base)) continue;
    entries.push({ name: base, text: await file.async("string") });
  }

  if (entries.length === 0) {
    throw new Error(
      "No usable TV Time CSVs found in this ZIP. Make sure you selected the official GDPR export."
    );
  }
  return collectTvTimeFiles(entries);
}

function normalizeTitle(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Prefer an exact (normalized) title match, else fall back to TMDB's top hit. */
function pickBestMatch(
  results: TmdbSearchResult[],
  name: string
): TmdbSearchResult | null {
  if (results.length === 0) return null;
  const target = normalizeTitle(name);
  return results.find((r) => normalizeTitle(r.name) === target) ?? results[0];
}

/** Resolves a TheTVDB episode id to TMDB numbering (null when unknown). */
export type EpisodeLookup = (
  tvdbEpisodeId: number
) => Promise<{ showId: number; season: number; number: number } | null>;

const epKey = (season: number, number: number) => `${season}:${number}`;

/** Number of separate watched stretches, in TMDB's aired order. Real watch
 * histories are mostly unbroken runs, so fewer runs = more plausible mapping. */
function countRuns(map: Map<string, number>, flat: Episode[]): number {
  let runs = 0;
  let inRun = false;
  for (const ep of flat) {
    const hit = map.has(epKey(ep.season, ep.number));
    if (hit && !inRun) runs++;
    inRun = hit;
  }
  return runs;
}

/**
 * Decide which TMDB episodes each exported watch maps to, returning
 * "season:number" -> watched_at (ms).
 *
 * TV Time numbers episodes the way TheTVDB does, which often differs from
 * TMDB for long anime: One Piece is split into ~20 short arcs on TVDB but into
 * different seasons with absolute episode numbers on TMDB, so "S2E1" in the
 * export doesn't exist on TMDB at all. Strategies, in order:
 *   1. Seasonal: match season + episode number directly. Used as-is when it
 *      resolves every watch and a spot check of one episode's TVDB id on TMDB
 *      agrees with it.
 *   2. Anchored: look up the first watched episode of each exported season by
 *      its TVDB id (TMDB `/find`), then walk TMDB's aired order from there.
 *   3. Absolute: with no lookups available, treat the export as one ascending
 *      count (season offsets = episodes in earlier seasons) and map that onto
 *      TMDB's aired order. Only used when it resolves more than seasonal.
 * Specials (season 0) are matched exactly, or by TVDB id when that fails.
 */
export async function resolveWatched(
  entry: ParsedShow,
  episodes: Episode[],
  showId: number,
  lookup: EpisodeLookup | null,
  now: number = Date.now()
): Promise<Map<string, number>> {
  const add = (map: Map<string, number>, key: string, at: number) => {
    const prev = map.get(key);
    if (prev == null || at > prev) map.set(key, at);
  };

  const tmdbKeys = new Set(episodes.map((e) => epKey(e.season, e.number)));
  // TMDB aired order, specials excluded.
  const flat = episodes
    .filter((e) => e.season > 0)
    .sort((a, b) => a.season - b.season || a.number - b.number);
  const flatIndex = new Map(flat.map((e, i) => [epKey(e.season, e.number), i]));

  const cache = new Map<number, { season: number; number: number } | null>();
  const find = async (tvdbEpisodeId: number | null | undefined) => {
    if (!lookup || tvdbEpisodeId == null) return null;
    if (cache.has(tvdbEpisodeId)) return cache.get(tvdbEpisodeId) ?? null;
    let ref: { season: number; number: number } | null = null;
    try {
      const hit = await lookup(tvdbEpisodeId);
      if (hit && hit.showId === showId) ref = { season: hit.season, number: hit.number };
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      ref = null;
    }
    cache.set(tvdbEpisodeId, ref);
    return ref;
  };

  if (entry.episodes.length > 0) {
    const regular = entry.episodes.filter((e) => e.season > 0);
    const specials = entry.episodes.filter((e) => e.season <= 0);

    // Strategy 1: seasonal.
    const seasonal = new Map<string, number>();
    for (const e of regular) {
      const key = epKey(e.season, e.number);
      if (tmdbKeys.has(key)) add(seasonal, key, e.watchedAt ?? now);
    }

    let chosen = seasonal;
    if (regular.length > 0) {
      // Spot-check the latest watched episode: if numbering diverges anywhere
      // it shows up there.
      const probe = [...regular]
        .filter((e) => e.tvdbId != null)
        .sort((a, b) => b.season - a.season || b.number - a.number)[0];
      const probeRef = probe ? await find(probe.tvdbId) : null;
      const seasonalComplete = seasonal.size === regular.length;
      const probeAgrees =
        !probeRef ||
        (probeRef.season === probe.season && probeRef.number === probe.number);

      if (!seasonalComplete || !probeAgrees) {
        // Group the export by season.
        const bySeason = new Map<number, ParsedEpisode[]>();
        for (const e of regular) {
          const list = bySeason.get(e.season) ?? [];
          list.push(e);
          bySeason.set(e.season, list);
        }
        const seasons = [...bySeason.keys()].sort((a, b) => a - b);
        for (const s of seasons) bySeason.get(s)!.sort((a, b) => a.number - b.number);

        // Strategy 2: anchored on TMDB lookups.
        const anchored = new Map<string, number>();
        let anchoredAny = false;
        let prev: { season: number; start: number; minN: number; maxN: number } | null =
          null;
        for (const s of seasons) {
          const list = bySeason.get(s)!;
          const minN = list[0].number;
          const maxN = list[list.length - 1].number;
          let start: number | null = null;
          const anchorEp = list.find((e) => e.tvdbId != null);
          const ref = anchorEp ? await find(anchorEp.tvdbId) : null;
          if (anchorEp && ref) {
            const idx = flatIndex.get(epKey(ref.season, ref.number));
            if (idx != null) {
              start = idx - (anchorEp.number - minN);
              anchoredAny = true;
            }
          }
          // No anchor: continue straight on from the previous exported season.
          if (start == null && prev && prev.season === s - 1) {
            start = prev.start + (prev.maxN - prev.minN + 1) + (minN - 1);
          }
          for (const e of list) {
            const i = start != null ? start + (e.number - minN) : -1;
            const target = i >= 0 ? flat[i] : undefined;
            if (target) {
              add(anchored, epKey(target.season, target.number), e.watchedAt ?? now);
            } else if (start == null && tmdbKeys.has(epKey(e.season, e.number))) {
              add(anchored, epKey(e.season, e.number), e.watchedAt ?? now);
            }
          }
          prev = start != null ? { season: s, start, minN, maxN } : null;
        }

        if (anchoredAny) {
          // Trust TMDB's own mapping unless it clearly recovered less.
          if (
            anchored.size > seasonal.size ||
            (anchored.size === seasonal.size &&
              countRuns(anchored, flat) <= countRuns(seasonal, flat))
          ) {
            chosen = anchored;
          }
        } else {
          // Strategy 3: absolute, from the export's own season sizes.
          const absolute = new Map<string, number>();
          let offset = 0;
          for (const s of seasons) {
            const list = bySeason.get(s)!;
            for (const e of list) {
              const target = flat[offset + e.number - 1];
              if (target) add(absolute, epKey(target.season, target.number), e.watchedAt ?? now);
            }
            offset += list[list.length - 1].number;
          }
          if (absolute.size > seasonal.size) chosen = absolute;
        }
      }
    }

    // Specials: exact match, else by TVDB id.
    const result = new Map(chosen);
    for (const e of specials) {
      const key = epKey(e.season, e.number);
      if (tmdbKeys.has(key)) {
        add(result, key, e.watchedAt ?? now);
        continue;
      }
      const ref = await find(e.tvdbId);
      if (ref && tmdbKeys.has(epKey(ref.season, ref.number))) {
        add(result, epKey(ref.season, ref.number), e.watchedAt ?? now);
      }
    }
    return result;
  }

  const watched = new Map<string, number>();
  if (entry.progress) {
    const { watchedAt } = entry.progress;
    let { season: pS, number: pE } = entry.progress;
    const ref = await find(entry.progress.tvdbId);
    if (ref && ref.season > 0) {
      pS = ref.season;
      pE = ref.number;
    }
    // Only the most-recent episode's real watch time is known; use it for the
    // whole caught-up range as a better estimate than import time.
    const at = watchedAt ?? now;
    for (const ep of flat) {
      if (ep.season < pS || (ep.season === pS && ep.number <= pE)) {
        add(watched, epKey(ep.season, ep.number), at);
      }
    }
  }
  return watched;
}

/** Look up a companion-CSV value by TVDB id, falling back to the title only
 * when either side has no id (so same-titled shows don't bleed into each other). */
function makeLookup<T>() {
  const byTvdb = new Map<number, T>();
  const byName = new Map<string, T>();
  const namesWithId = new Set<string>();
  return {
    set(tvdbId: number | null, name: string, value: T) {
      const nt = name ? normalizeTitle(name) : "";
      if (tvdbId != null) {
        byTvdb.set(tvdbId, value);
        if (nt) namesWithId.add(nt);
      }
      if (nt) byName.set(nt, value);
    },
    get(tvdbId: number | null, name: string): T | undefined {
      const nt = name ? normalizeTitle(name) : "";
      if (tvdbId != null) {
        const hit = byTvdb.get(tvdbId);
        if (hit !== undefined) return hit;
        // The companion row carries an id for this title, but not ours: it is
        // a different show with the same name.
        if (nt && namesWithId.has(nt)) return undefined;
      }
      return nt ? byName.get(nt) : undefined;
    },
  };
}

/** Enrich parsed shows with authoritative status + expected-seen from the
 * companion CSVs, matching on TVDB id first, then normalized title.
 * Also adds companion-only shows (e.g. for_later with no watch rows). */
export function enrichEntries(
  parsed: ParsedShow[],
  userData: UserShowDatum[],
  followed: FollowedDatum[],
  specialStatus: SpecialStatusDatum[]
) {
  const seen = makeLookup<number>();
  const userFollowed = makeLookup<boolean>();
  for (const u of userData) {
    seen.set(u.tvdbId, u.name, u.seen);
    userFollowed.set(u.tvdbId, u.name, u.isFollowed);
  }

  // followed_tv_show.csv's `followed_at` is the authoritative "date added".
  const followedAt = makeLookup<number>();
  for (const f of followed) {
    if (f.followedAt != null) followedAt.set(f.tvdbId, f.name, f.followedAt);
  }

  // Priority: archived → completed, for_later → plan, actively followed →
  // watching, no longer followed → unfollowed. Leave ambiguous rows to the
  // tracking log's own flags.
  const status = makeLookup<ShowStatus | "unfollowed">();
  for (const f of followed) {
    if (f.archived) status.set(f.tvdbId, f.name, "completed");
    else if (f.active) status.set(f.tvdbId, f.name, "watching");
    else status.set(f.tvdbId, f.name, "unfollowed");
  }

  for (const s of specialStatus) {
    if (s.status !== "for_later") continue;
    // Don't demote an archived/completed show back to plan.
    if (status.get(s.tvdbId, s.name) === "completed") continue;
    status.set(s.tvdbId, s.name, "plan");
  }

  const hasShow = (tvdbId: number | null, name: string) => {
    const nt = name ? normalizeTitle(name) : "";
    return parsed.some((p) =>
      tvdbId != null && p.tvdbId != null
        ? p.tvdbId === tvdbId
        : !!nt && normalizeTitle(p.name) === nt
    );
  };

  const addMissing = (
    tvdbId: number | null,
    name: string,
    st: ShowStatus
  ) => {
    if ((!name && tvdbId == null) || hasShow(tvdbId, name)) return;
    parsed.push({
      name: name || `Show ${tvdbId}`,
      tvdbId,
      status: st,
      episodes: [],
      expectedSeen: seen.get(tvdbId, name),
      followedAt: followedAt.get(tvdbId, name) ?? null,
      followed: true,
    });
  };

  // Plan-to-watch / followed shows that never appear in the tracking log.
  for (const s of specialStatus) {
    if (s.status === "for_later") addMissing(s.tvdbId, s.name, "plan");
  }
  for (const f of followed) {
    if (f.archived) addMissing(f.tvdbId, f.name, "completed");
    else if (f.active) addMissing(f.tvdbId, f.name, "watching");
  }

  for (const entry of parsed) {
    const n = seen.get(entry.tvdbId, entry.name);
    if (n != null) entry.expectedSeen = n;

    const st = status.get(entry.tvdbId, entry.name);
    if (st === "unfollowed") entry.followed = false;
    else if (st) {
      entry.status = st;
      entry.followed = true;
    }
    if (st == null && userFollowed.get(entry.tvdbId, entry.name) === false) {
      entry.followed = false;
    }

    // Prefer the explicit followed_at; keep the tracking-log created_at as a
    // fallback so shows missing from followed_tv_show.csv still get a real date.
    const at = followedAt.get(entry.tvdbId, entry.name);
    if (at != null) entry.followedAt = at;
  }

  for (let i = parsed.length - 1; i >= 0; i--) {
    const entry = parsed[i];
    const watchedAny = entry.episodes.length > 0 || entry.progress != null;
    if (entry.followed === false) {
      // Shows the user removed from TV Time: keep their watch history as
      // "dropped", but don't resurrect ones that were never watched.
      if (entry.status === "plan") continue;
      if (watchedAny) entry.status = "dropped";
      else parsed.splice(i, 1);
    } else if (entry.status === "watching" && !watchedAny && !entry.expectedSeen) {
      // Followed but never started: that's TV Time's "not started yet" list.
      entry.status = "plan";
    }
  }
}

function assertNotAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    const err = new Error("Import cancelled");
    err.name = "AbortError";
    throw err;
  }
}

/** Run async work over `items` with a fixed worker pool. */
async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
  signal?: AbortSignal
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Math.min(Math.max(1, concurrency), items.length);

  async function worker() {
    while (true) {
      assertNotAborted(signal);
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  }

  await Promise.all(Array.from({ length: workers }, () => worker()));
  return results;
}

async function resolveShowMatch(
  entry: ParsedShow
): Promise<TmdbSearchResult | null> {
  if (entry.tvdbId != null) {
    const byId = await findShowByTvdbId(entry.tvdbId);
    if (byId) return byId;
  }
  return pickBestMatch(await searchShows(entry.name), entry.name);
}

async function resolveMovieMatch(
  entry: ParsedMovie
): Promise<TmdbSearchResult | null> {
  const results = await searchMovies(entry.name);
  const year = entry.releaseYear;
  if (year != null) {
    const byYear =
      results.find((r) => r.first_air_date?.startsWith(String(year))) ?? null;
    if (byYear) return byYear;
  }
  return results[0] ?? null;
}

/**
 * Write one parsed TV Time show into the local library, using an optional
 * explicit TMDB id (manual rematch) or auto-resolution.
 */
export async function importParsedShow(
  entry: ParsedShow,
  tmdbId?: number
): Promise<MatchedShow> {
  let best: TmdbSearchResult | null = null;
  if (tmdbId != null) {
    const detail = await getShowDetail(tmdbId);
    best = {
      id: detail.id,
      name: detail.name,
      poster_path: detail.poster_path,
      overview: detail.overview,
      first_air_date: detail.first_air_date,
      media_type: "tv",
    };
  } else {
    best = await resolveShowMatch(entry);
  }
  if (!best) {
    throw new Error(`No TMDB match for "${entry.name}"`);
  }

  const show: Show = {
    id: best.id,
    title: best.name,
    poster_path: best.poster_path,
    overview: best.overview,
    first_air_date: best.first_air_date,
    status: entry.status,
    added_at: entry.followedAt ?? Date.now(),
    source: "tvtime",
    media_type: "tv",
    watched_at: null,
  };
  await upsertShow(show);
  await setShowStatus(best.id, entry.status);

  const needsSpecials = entry.episodes.some((e) => e.season === 0);
  const episodes = await getAllEpisodes(best.id, needsSpecials);
  const watchedMap = await resolveWatched(
    entry,
    episodes,
    best.id,
    findEpisodeByTvdbId
  );

  const withWatched: Episode[] = episodes.map((ep) => ({
    ...ep,
    watched_at: watchedMap.get(`${ep.season}:${ep.number}`) ?? null,
  }));
  await upsertEpisodes(withWatched);
  await syncShowCompletion(best.id, { demote: false });

  return {
    name: entry.name,
    matchedTitle: best.name,
    watched: watchedMap.size,
    // The watch log is the ground truth when present; TV Time's own
    // `nb_episodes_seen` counter drifts from it for many shows.
    expected: entry.episodes.length || entry.expectedSeen || watchedMap.size,
  };
}

/** Rematch an unmatched show to a specific TMDB title and restore watches. */
export async function rematchShow(
  entry: ParsedShow,
  tmdbId: number
): Promise<MatchedShow> {
  return importParsedShow(entry, tmdbId);
}

export async function importParsedMovie(
  entry: ParsedMovie,
  tmdbId?: number
): Promise<MatchedMovie> {
  let best: TmdbSearchResult | null = null;
  if (tmdbId != null) {
    const detail = await getMovieDetail(tmdbId);
    best = {
      id: detail.id,
      name: detail.title,
      poster_path: detail.poster_path,
      overview: detail.overview,
      first_air_date: detail.release_date,
      media_type: "movie",
    };
  } else {
    best = await resolveMovieMatch(entry);
  }
  if (!best) {
    throw new Error(`No TMDB match for movie "${entry.name}"`);
  }

  const show: Show = {
    id: best.id,
    media_type: "movie",
    title: best.name,
    poster_path: best.poster_path,
    overview: best.overview,
    first_air_date: best.first_air_date,
    status: entry.watched
      ? "completed"
      : entry.status === "plan"
      ? "plan"
      : "watching",
    added_at: entry.watchedAt ?? Date.now(),
    source: "tvtime",
    watched_at: entry.watched ? entry.watchedAt ?? Date.now() : null,
  };
  await upsertShow(show);
  if (entry.watched) await setMovieWatched(best.id, true);
  else await setShowStatus(best.id, show.status, "movie");

  return {
    name: entry.name,
    matchedTitle: best.name,
    watched: entry.watched,
  };
}

function buildParsedPayload(files: TvTimeFiles): {
  parsed: ParsedShow[];
  movieEntries: ParsedMovie[];
  stats: TvTimeStats | null;
} {
  const parsed = parseTvTimeCsv(files.tracking);
  let stats = parseTvTimeStats(files.tracking);
  if (files.userStatistics) {
    const fallback = parseUserStatistics(files.userStatistics);
    if (fallback) {
      stats = {
        totalRuntimeSeconds:
          stats?.totalRuntimeSeconds ?? fallback.totalRuntimeSeconds,
        episodeWatchCount:
          stats?.episodeWatchCount ?? fallback.episodeWatchCount,
      };
    }
  }
  const userData = files.userShowData
    ? parseUserShowData(files.userShowData)
    : [];
  const followed = files.followed ? parseFollowedShows(files.followed) : [];
  const specialStatus = files.specialStatus
    ? parseSpecialStatus(files.specialStatus)
    : [];
  enrichEntries(parsed, userData, followed, specialStatus);

  const movieCsv = files.trackingMovies ?? files.tracking;
  const movieEntries = parseTvTimeMovies(movieCsv);
  return { parsed, movieEntries, stats };
}

/** Preview matches without writing to the database. */
export async function previewTvTimeImport(
  files: TvTimeFiles,
  options: ImportOptions = {}
): Promise<ImportPreview> {
  const { parsed, movieEntries, stats } = buildParsedPayload(files);
  const concurrency = options.concurrency ?? 4;
  const total = parsed.length + movieEntries.length;
  let done = 0;

  const shows = await mapPool(
    parsed,
    concurrency,
    async (entry) => {
      assertNotAborted(options.signal);
      options.onProgress?.({
        current: ++done,
        total,
        label: entry.name,
      });
      try {
        const best = await resolveShowMatch(entry);
        return {
          name: entry.name,
          matchTitle: best?.name ?? null,
          tmdbId: best?.id ?? null,
          episodeCount: entry.episodes.length || entry.expectedSeen || 0,
          status: entry.status,
        };
      } catch {
        return {
          name: entry.name,
          matchTitle: null,
          tmdbId: null,
          episodeCount: entry.episodes.length || entry.expectedSeen || 0,
          status: entry.status,
        };
      }
    },
    options.signal
  );

  const movies = await mapPool(
    movieEntries,
    concurrency,
    async (entry) => {
      assertNotAborted(options.signal);
      options.onProgress?.({
        current: ++done,
        total,
        label: entry.name,
      });
      try {
        const best = await resolveMovieMatch(entry);
        return {
          name: entry.name,
          matchTitle: best?.name ?? null,
          tmdbId: best?.id ?? null,
          watched: entry.watched,
        };
      } catch {
        return {
          name: entry.name,
          matchTitle: null,
          tmdbId: null,
          watched: entry.watched,
        };
      }
    },
    options.signal
  );

  return {
    shows,
    movies,
    totalRuntimeSeconds: stats?.totalRuntimeSeconds ?? null,
    episodeWatchCount: stats?.episodeWatchCount ?? null,
  };
}

export async function runTvTimeImport(
  files: TvTimeFiles,
  options: ImportOptions | ((p: ImportProgress) => void) = {}
): Promise<ImportSummary> {
  const opts: ImportOptions =
    typeof options === "function" ? { onProgress: options } : options;
  const concurrency = opts.concurrency ?? 4;
  const { parsed, movieEntries, stats } = buildParsedPayload(files);

  const summary: ImportSummary = {
    matched: [],
    unmatched: [],
    failed: [],
    moviesMatched: [],
    moviesUnmatched: [],
    totalRuntimeSeconds: stats?.totalRuntimeSeconds ?? null,
    episodeWatchCount: stats?.episodeWatchCount ?? null,
  };

  if (
    !opts.dryRun &&
    stats?.totalRuntimeSeconds != null &&
    stats.totalRuntimeSeconds > 0
  ) {
    await setSetting(
      SETTING_TVTIME_RUNTIME_SEC,
      String(stats.totalRuntimeSeconds)
    );
  }

  const total = parsed.length + movieEntries.length;
  let done = 0;
  let cancelled = false;

  const bump = (label: string) => {
    opts.onProgress?.({ current: ++done, total, label });
  };

  try {
    if (opts.dryRun) {
      // Dry-run path kept for callers that pass dryRun into runTvTimeImport
      // directly; prefer previewTvTimeImport for a typed preview result.
      const preview = await previewTvTimeImport(files, opts);
      for (const s of preview.shows) {
        if (s.matchTitle) {
          summary.matched.push({
            name: s.name,
            matchedTitle: s.matchTitle,
            watched: 0,
            expected: s.episodeCount,
          });
        } else {
          const entry = parsed.find((p) => p.name === s.name)!;
          summary.unmatched.push({ name: s.name, entry });
        }
      }
      for (const m of preview.movies) {
        if (m.matchTitle) {
          summary.moviesMatched.push({
            name: m.name,
            matchedTitle: m.matchTitle,
            watched: m.watched,
          });
        } else {
          const entry = movieEntries.find((p) => p.name === m.name)!;
          summary.moviesUnmatched.push({ name: m.name, entry });
        }
      }
      return summary;
    }

    await mapPool(
      parsed,
      concurrency,
      async (entry) => {
        assertNotAborted(opts.signal);
        bump(entry.name);
        try {
          const result = await importParsedShow(entry);
          summary.matched.push(result);
        } catch (err: any) {
          if (err?.name === "AbortError") throw err;
          if (
            typeof err?.message === "string" &&
            err.message.startsWith('No TMDB match')
          ) {
            summary.unmatched.push({ name: entry.name, entry });
          } else {
            summary.failed.push({
              name: entry.name,
              error: err?.message ?? "Unknown error",
            });
          }
        }
      },
      opts.signal
    );

    await mapPool(
      movieEntries,
      concurrency,
      async (entry) => {
        assertNotAborted(opts.signal);
        bump(entry.name);
        try {
          const result = await importParsedMovie(entry);
          summary.moviesMatched.push(result);
        } catch (err: any) {
          if (err?.name === "AbortError") throw err;
          if (
            typeof err?.message === "string" &&
            err.message.startsWith('No TMDB match')
          ) {
            summary.moviesUnmatched.push({ name: entry.name, entry });
          } else {
            summary.failed.push({
              name: entry.name,
              error: err?.message ?? "Unknown error",
            });
          }
        }
      },
      opts.signal
    );
  } catch (err: any) {
    if (err?.name === "AbortError") {
      summary.cancelled = true;
      cancelled = true;
    } else {
      throw err;
    }
  }

  if (cancelled) summary.cancelled = true;
  return summary;
}

/** Parse movie rows from tracking-prod-records.csv (v1). */
export function parseTvTimeMovies(csvText: string): ParsedMovie[] {
  const rows = parseCsv(csvText);
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (names: string[]) => {
    for (const n of names) {
      const i = header.indexOf(n);
      if (i >= 0) return i;
    }
    return -1;
  };
  const nameIdx = idx(["movie_name", "movie", "name"]);
  const typeIdx = idx(["type", "action"]);
  const entityIdx = idx(["entity_type"]);
  const uuidIdx = idx(["uuid"]);
  const createdIdx = idx(["created_at", "updated_at", "watched_at"]);
  const releaseIdx = idx(["release_date", "movie_release_date"]);
  if (nameIdx < 0) return [];

  // Keyed by the movie's TV Time uuid when present (a title can repeat).
  const byKey = new Map<string, ParsedMovie>();

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const name = (row[nameIdx] ?? "").trim();
    if (!name) continue;
    const entity = (entityIdx >= 0 ? row[entityIdx] ?? "" : "").toLowerCase();
    if (entity && entity !== "movie") continue;
    const type = (typeIdx >= 0 ? row[typeIdx] ?? "" : "").toLowerCase();
    if (
      type.startsWith("watch-episode") ||
      type.startsWith("user-series") ||
      type.includes("episode")
    ) {
      continue;
    }

    const isPlan =
      type === "towatch" || type.includes("towatch") || type.includes("plan");
    const watched = !isPlan && type !== "follow" && type.includes("watch");

    const watchedAt = parseTimestamp(createdIdx >= 0 ? row[createdIdx] : "");
    const releaseRaw = releaseIdx >= 0 ? row[releaseIdx] : "";
    const releaseYear = releaseRaw
      ? parseInt(String(releaseRaw).slice(0, 4), 10)
      : NaN;
    const year = Number.isFinite(releaseYear) ? releaseYear : null;

    const uuid = uuidIdx >= 0 ? (row[uuidIdx] ?? "").trim() : "";
    const key = uuid || name.toLowerCase();
    let movie = byKey.get(key);
    if (!movie) {
      movie = {
        name,
        watched: false,
        status: "watching",
        watchedAt: null,
        releaseYear: year,
      };
      byKey.set(key, movie);
    }
    if (movie.releaseYear == null && year != null) movie.releaseYear = year;

    if (watched) {
      movie.watched = true;
      movie.status = "completed";
      if (
        watchedAt != null &&
        (movie.watchedAt == null || watchedAt > movie.watchedAt)
      ) {
        movie.watchedAt = watchedAt;
      }
    } else if (isPlan && !movie.watched) {
      movie.status = "plan";
    }
  }

  return [...byKey.values()];
}
