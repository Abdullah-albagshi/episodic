import { describe, expect, it } from "vitest";
import { newEpisodeCount } from "./badge";

const now = new Date(2026, 11, 20, 15, 0); // 20 Dec 2026, afternoon
const ep = (air_date: string | null, watched_at: number | null = null, season = 1) => ({
  episode: { air_date, watched_at, season },
});

describe("newEpisodeCount", () => {
  it("counts unwatched episodes from the last 7 days, today included", () => {
    expect(newEpisodeCount([ep("2026-12-20"), ep("2026-12-14"), ep("2026-12-17")], now)).toBe(3);
  });
  it("leaves out older, future, watched, special and undated episodes", () => {
    expect(
      newEpisodeCount(
        [ep("2026-12-13"), ep("2026-12-21"), ep("2026-12-19", 1), ep("2026-12-19", null, 0), ep(null)],
        now,
      ),
    ).toBe(0);
  });
});
