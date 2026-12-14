import { describe, expect, it, vi } from "vitest";

// The importer's DB/TMDB modules pull in Expo native code; the functions under
// test are pure, so stub them out.
vi.mock("../../db", () => ({}));
vi.mock("../../tmdb", () => ({}));

import {
  enrichEntries,
  parseFollowedShows,
  parseTvTimeCsv,
  parseTvTimeMovies,
  parseUserShowData,
  resolveWatched,
  type EpisodeLookup,
  type ParsedShow,
} from "../tvtime";
import type { Episode } from "../../types";

const SHOW_ID = 999;

/** Build TMDB episodes from [season, firstNumber, count] triples. */
function tmdbEpisodes(layout: [number, number, number][]): Episode[] {
  const out: Episode[] = [];
  for (const [season, first, count] of layout) {
    for (let i = 0; i < count; i++) {
      out.push({
        show_id: SHOW_ID,
        season,
        number: first + i,
        title: null,
        air_date: null,
        watched_at: null,
        still_path: null,
      });
    }
  }
  return out;
}

/** Export episodes from [season, count] triples, with TVDB ids = absolute no. + 1000. */
function exportShow(arcs: [number, number][]): ParsedShow {
  const episodes: ParsedShow["episodes"] = [];
  let abs = 0;
  for (const [season, count] of arcs) {
    for (let n = 1; n <= count; n++) {
      abs++;
      episodes.push({ season, number: n, watchedAt: abs, tvdbId: 1000 + abs });
    }
  }
  return { name: "Long Anime", tvdbId: 1, status: "watching", episodes };
}

const keysInOrder = (m: Map<string, number>) =>
  [...m.keys()].sort((a, b) => {
    const [as, an] = a.split(":").map(Number);
    const [bs, bn] = b.split(":").map(Number);
    return as - bs || an - bn;
  });

describe("resolveWatched", () => {
  // Export: short TVDB-style arcs (8 + 22 + 5 = 35 episodes).
  const entry = exportShow([
    [1, 8],
    [2, 22],
    [3, 5],
  ]);

  it("maps arc seasons onto TMDB's absolute-numbered seasons via TVDB ids", async () => {
    // TMDB: two big seasons, episodes numbered absolutely (S2 starts at 21).
    const tmdb = tmdbEpisodes([
      [1, 1, 20],
      [2, 21, 20],
    ]);
    const lookup: EpisodeLookup = async (id) => {
      const abs = id - 1000;
      return {
        showId: SHOW_ID,
        season: abs <= 20 ? 1 : 2,
        number: abs,
      };
    };
    const map = await resolveWatched(entry, tmdb, SHOW_ID, lookup, 0);
    expect(map.size).toBe(35);
    expect(keysInOrder(map)[0]).toBe("1:1");
    expect(keysInOrder(map).at(-1)).toBe("2:35");
    // Watch dates follow the episodes they belong to.
    expect(map.get("2:21")).toBe(21);
  });

  it("falls back to absolute numbering when TMDB lookups are unavailable", async () => {
    const tmdb = tmdbEpisodes([
      [1, 1, 20],
      [2, 21, 20],
    ]);
    const map = await resolveWatched(entry, tmdb, SHOW_ID, null, 0);
    expect(map.size).toBe(35);
    expect(map.get("2:35")).toBe(35);
  });

  it("detects seasons split differently even when every number exists on TMDB", async () => {
    // TMDB numbers per season (1..N) but with different boundaries: 20 + 20.
    // Seasonal matching "finds" all 35 keys, but they're the wrong episodes.
    const tmdb = tmdbEpisodes([
      [1, 1, 20],
      [2, 1, 20],
    ]);
    const lookup: EpisodeLookup = async (id) => {
      const abs = id - 1000;
      return {
        showId: SHOW_ID,
        season: abs <= 20 ? 1 : 2,
        number: abs <= 20 ? abs : abs - 20,
      };
    };
    const map = await resolveWatched(entry, tmdb, SHOW_ID, lookup, 0);
    expect(map.size).toBe(35);
    expect(map.get("1:20")).toBe(20);
    expect(map.get("2:15")).toBe(35);
    expect(map.has("2:16")).toBe(false);
  });

  it("keeps plain season matching for normal shows, gaps included", async () => {
    const tmdb = tmdbEpisodes([
      [1, 1, 10],
      [2, 1, 10],
      [3, 1, 10],
    ]);
    // Watched half of S1, skipped S2, then S3.
    const show: ParsedShow = {
      name: "Normal",
      tvdbId: 2,
      status: "watching",
      episodes: [
        ...[1, 2, 3, 4, 5].map((n) => ({
          season: 1,
          number: n,
          watchedAt: n,
          tvdbId: 100 + n,
        })),
        ...[1, 2, 3].map((n) => ({
          season: 3,
          number: n,
          watchedAt: 10 + n,
          tvdbId: 300 + n,
        })),
      ],
    };
    const lookup = vi.fn<EpisodeLookup>(async (id) => ({
      showId: SHOW_ID,
      season: Math.floor(id / 100),
      number: id % 100,
    }));
    const map = await resolveWatched(show, tmdb, SHOW_ID, lookup, 0);
    expect(keysInOrder(map)).toEqual(["1:1", "1:2", "1:3", "1:4", "1:5", "3:1", "3:2", "3:3"]);
    // One spot check only.
    expect(lookup).toHaveBeenCalledTimes(1);

    // Same result with no lookups at all.
    const noLookup = await resolveWatched(show, tmdb, SHOW_ID, null, 0);
    expect(keysInOrder(noLookup)).toEqual(keysInOrder(map));
  });

  it("ignores lookups that point at a different TMDB show", async () => {
    const tmdb = tmdbEpisodes([[1, 1, 10]]);
    const show = exportShow([[1, 3]]);
    const lookup: EpisodeLookup = async () => ({ showId: 1, season: 1, number: 9 });
    const map = await resolveWatched(show, tmdb, SHOW_ID, lookup, 0);
    expect(keysInOrder(map)).toEqual(["1:1", "1:2", "1:3"]);
  });

  it("uses the progress episode's TVDB id when there are no watch rows", async () => {
    const tmdb = tmdbEpisodes([
      [1, 1, 20],
      [2, 21, 20],
    ]);
    const show: ParsedShow = {
      name: "Progress only",
      tvdbId: 3,
      status: "watching",
      episodes: [],
      progress: { season: 3, number: 2, watchedAt: 5, tvdbId: 77 },
    };
    const lookup: EpisodeLookup = async () => ({ showId: SHOW_ID, season: 2, number: 25 });
    const map = await resolveWatched(show, tmdb, SHOW_ID, lookup, 0);
    expect(map.size).toBe(25);
    expect(map.has("2:26")).toBe(false);
  });
});

const V2_HEADER =
  "key,series_name,s_id,season_number,episode_number,ep_id,created_at,is_followed,is_archived,is_for_later,most_recent_ep_watched";

describe("parseTvTimeCsv", () => {
  it("keeps two shows with the same title apart by TVDB id", () => {
    const csv = [
      V2_HEADER,
      "watch-episode-a,Reboot Show,10,1,1,501,2020-01-01 00:00:00,,,,",
      "watch-episode-b,Reboot Show,20,1,1,601,2021-01-01 00:00:00,,,,",
      "watch-episode-c,Reboot Show,20,1,2,602,2021-01-02 00:00:00,,,,",
    ].join("\n");
    const shows = parseTvTimeCsv(csv);
    expect(shows).toHaveLength(2);
    const byId = Object.fromEntries(shows.map((s) => [s.tvdbId, s]));
    expect(byId[10].episodes).toHaveLength(1);
    expect(byId[20].episodes).toHaveLength(2);
    expect(byId[20].episodes[0].tvdbId).toBe(601);
  });

  it("reads the TVDB episode id from the progress blob", () => {
    const csv = [
      V2_HEADER,
      "user-series-x,Blob Show,30,,,,2020-01-01 00:00:00,true,false,false,map[ep_id:9.061384e+06 ep_no:5 s_no:2 uuid:u watch_date:1.652128521883752e+15]",
    ].join("\n");
    const [show] = parseTvTimeCsv(csv);
    expect(show.progress).toMatchObject({ season: 2, number: 5, tvdbId: 9061384 });
  });
});

describe("enrichEntries", () => {
  it("imports unfollowed shows with history as dropped and skips the rest", () => {
    const csv = [
      V2_HEADER,
      "user-series-1,Gave Up,40,,,,2020-01-01 00:00:00,false,false,false,",
      "watch-episode-1,Gave Up,40,1,1,1,2020-01-02 00:00:00,,,,",
      "user-series-2,Never Started,41,,,,2020-01-01 00:00:00,false,false,false,",
      "user-series-3,Still Watching,42,,,,2020-01-01 00:00:00,true,false,false,",
      "watch-episode-3,Still Watching,42,1,1,3,2020-01-02 00:00:00,,,,",
    ].join("\n");
    const parsed = parseTvTimeCsv(csv);
    const followed = parseFollowedShows(
      [
        "active,archived,tv_show_name,tv_show_id,created_at",
        "0,0,Gave Up,40,2020-01-01 00:00:00",
        "0,0,Never Started,41,2020-01-01 00:00:00",
        "1,0,Still Watching,42,2020-01-01 00:00:00",
      ].join("\n")
    );
    enrichEntries(parsed, [], followed, []);
    const byName = Object.fromEntries(parsed.map((s) => [s.name, s.status]));
    expect(byName).toEqual({ "Gave Up": "dropped", "Still Watching": "watching" });
  });

  it("doesn't let same-titled companion rows leak across shows", () => {
    const csv = [
      V2_HEADER,
      "watch-episode-a,Twin,50,1,1,1,2020-01-01 00:00:00,,,,",
      "watch-episode-b,Twin,51,1,1,2,2020-01-01 00:00:00,,,,",
    ].join("\n");
    const parsed = parseTvTimeCsv(csv);
    const userData = parseUserShowData(
      ["tv_show_id,is_followed,nb_episodes_seen,tv_show_name", "51,1,9,Twin"].join("\n")
    );
    enrichEntries(parsed, userData, [], []);
    const byId = Object.fromEntries(parsed.map((s) => [s.tvdbId, s.expectedSeen]));
    expect(byId).toEqual({ 50: undefined, 51: 9 });
  });
});

describe("parseTvTimeMovies", () => {
  const header =
    "uuid,type,entity_type,movie_name,series_name,created_at,release_date";

  it("merges follow + watch rows into one watched movie with a UTC date", () => {
    const csv = [
      header,
      "m1,follow,movie,Film One,,2020-02-18 00:11:52,",
      "m1,watch,movie,Film One,,2021-07-07 13:41:48,2016-12-28 00:00:00",
      ",watch,episode,,Some Show,2021-01-01 00:00:00,",
    ].join("\n");
    const movies = parseTvTimeMovies(csv);
    expect(movies).toEqual([
      {
        name: "Film One",
        watched: true,
        status: "completed",
        watchedAt: Date.UTC(2021, 6, 7, 13, 41, 48),
        releaseYear: 2016,
      },
    ]);
  });

  it("treats follow + towatch as plan to watch", () => {
    const csv = [
      header,
      "m2,follow,movie,Film Two,,2023-02-06 14:36:49,2004-11-19 00:00:00",
      "m2,towatch,movie,Film Two,,2023-02-06 14:36:49,2004-11-19 00:00:00",
    ].join("\n");
    const [movie] = parseTvTimeMovies(csv);
    expect(movie).toMatchObject({ watched: false, status: "plan", releaseYear: 2004 });
  });
});

describe("enrichEntries statuses", () => {
  it("files followed-but-never-started shows under plan to watch", () => {
    const csv = [
      V2_HEADER,
      "user-series-1,Not Started,60,,,,2020-01-01 00:00:00,true,false,false,",
      "user-series-2,Started,61,,,,2020-01-01 00:00:00,true,false,false,",
      "watch-episode-2,Started,61,1,1,1,2020-01-02 00:00:00,,,,",
    ].join("\n");
    const parsed = parseTvTimeCsv(csv);
    enrichEntries(parsed, [], [], []);
    const byName = Object.fromEntries(parsed.map((s) => [s.name, s.status]));
    expect(byName).toEqual({ "Not Started": "plan", Started: "watching" });
  });
});
