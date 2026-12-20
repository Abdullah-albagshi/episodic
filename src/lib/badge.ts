import { isEpisodeReleased } from "./episodes";
import type { Episode } from "./types";

const WEEK_MS = 7 * 86_400_000;

/**
 * Episodes that came out in the last 7 days (today included) and aren't watched yet.
 * This is the number on the app icon and on the Upcoming tab.
 */
export function newEpisodeCount(
  items: { episode: Pick<Episode, "air_date" | "watched_at" | "season"> }[],
  now = new Date(),
): number {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - WEEK_MS + 86_400_000;
  let count = 0;
  for (const { episode: e } of items) {
    if (e.watched_at != null || e.season === 0 || !e.air_date) continue;
    if (!isEpisodeReleased(e, now)) continue;
    const t = new Date(e.air_date + "T00:00:00").getTime();
    if (t >= start) count++;
  }
  return count;
}
