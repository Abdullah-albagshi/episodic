"use client";

import { ChevronRight, CircleCheck, CircleCheckBig, Eye, Loader2 } from "lucide-react";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { EpisodeStill, ProgressBar, WatchCheck } from "@/components/media";
import { formatDateYmd } from "@/lib/dates";
import { isEpisodeReleased } from "@/lib/episodes";
import { haptic } from "@/lib/haptics";
import type { Episode } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface EpisodeSection {
  season: number;
  data: Episode[];
  watched: number;
  total: number;
  collapsed: boolean;
}

/** Collapsible season header with its own progress and "mark season" toggle. */
export const SeasonHeader = memo(function SeasonHeader({
  section: s,
  inLibrary,
  pending,
  onToggleCollapse,
  onToggleSeason,
}: {
  section: EpisodeSection;
  inLibrary: boolean;
  pending: boolean;
  onToggleCollapse: (season: number) => void;
  onToggleSeason: (section: EpisodeSection) => void;
}) {
  const { t } = useTranslation();
  const allWatched = s.watched === s.total && s.total > 0;
  return (
    <div className="px-4 pt-4 pb-1">
      <div className="flex items-center rounded-2xl border border-foreground/5 bg-card pe-2">
        <button
          type="button"
          aria-expanded={!s.collapsed}
          onClick={() => {
            haptic("selection");
            onToggleCollapse(s.season);
          }}
          className="flex min-w-0 flex-1 items-center gap-2.5 py-3 ps-3 text-start transition-transform active:scale-[0.985]"
        >
          <ChevronRight
            className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-300 rtl:-scale-x-100", !s.collapsed && "rotate-90 rtl:-rotate-90")}
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2">
              <span className="text-base font-bold">{s.season === 0 ? t("show.specials") : t("show.season", { n: s.season })}</span>
              <span className="text-xs text-muted-foreground">{inLibrary ? `${s.watched}/${s.total}` : t("show.episodeCount", { count: s.total })}</span>
            </span>
            {inLibrary && s.total > 0 && (
              <span className="mt-2 block pe-2">
                <ProgressBar value={s.watched} total={s.total} className="h-1" />
              </span>
            )}
          </span>
        </button>
        {inLibrary && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              haptic(allWatched ? "light" : "success");
              onToggleSeason(s);
            }}
            aria-label={allWatched ? t("show.markSeasonUnwatched") : t("show.markSeasonWatched")}
            className="grid size-10 place-items-center transition-transform active:scale-90"
          >
            {pending ? (
              <Loader2 className="size-5 animate-spin text-primary" />
            ) : allWatched ? (
              <CircleCheckBig className="ep-pop size-[26px] text-success" />
            ) : (
              <CircleCheck className="size-[26px] text-muted-foreground/70" />
            )}
          </button>
        )}
      </div>
    </div>
  );
});

/**
 * One episode: still, title, dates and a watch toggle. Memoized on the fields it shows, so
 * toggling one episode doesn't re-render the whole list.
 */
export const EpisodeRow = memo(
  function EpisodeRow({
    episode: e,
    inLibrary,
    pending,
    onToggle,
  }: {
    episode: Episode;
    inLibrary: boolean;
    pending: boolean;
    onToggle: (e: Episode) => void;
  }) {
    const { t } = useTranslation();
    const watched = e.watched_at != null;
    const released = isEpisodeReleased(e);
    const press = () => {
      if (!inLibrary || pending) return;
      haptic(watched ? "light" : "success");
      onToggle(e);
    };
    return (
      <div
        role={inLibrary ? "checkbox" : undefined}
        aria-checked={inLibrary ? watched : undefined}
        aria-busy={pending || undefined}
        tabIndex={inLibrary ? 0 : undefined}
        onClick={press}
        onKeyDown={(ev) => (ev.key === " " || ev.key === "Enter") && (ev.preventDefault(), press())}
        aria-label={t("show.episodeAria", { n: e.number, title: e.title ?? "" })}
        className={cn("flex items-center gap-3 px-4 py-2 select-none [content-visibility:auto] [contain-intrinsic-size:auto_74px]", inLibrary && "cursor-pointer active:bg-foreground/5")}
      >
        <EpisodeStill path={e.still_path} className={cn("h-[58px] w-[104px] shrink-0 rounded-xl", !released && "opacity-60")}>
          <span className="absolute start-1.5 bottom-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white" dir="ltr">
            E{e.number}
          </span>
        </EpisodeStill>
        <div className="min-w-0 flex-1">
          <p className={cn("line-clamp-2 text-sm font-semibold", watched && "text-muted-foreground")} dir="auto">
            {e.title ?? t("card.episodeN", { n: e.number })}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
            {e.air_date ? (
              <span className={released ? "text-muted-foreground" : "text-warning"}>{released ? e.air_date : t("show.airs", { date: e.air_date })}</span>
            ) : (
              <span className="text-muted-foreground">{t("show.tba")}</span>
            )}
            {watched && (
              <span className="flex items-center gap-1 text-success">
                <Eye className="size-3" /> {formatDateYmd(e.watched_at!)}
              </span>
            )}
          </p>
        </div>
        {inLibrary && <WatchCheck checked={watched} pending={pending} size={28} />}
      </div>
    );
  },
  (a, b) =>
    a.inLibrary === b.inLibrary &&
    a.pending === b.pending &&
    a.onToggle === b.onToggle &&
    a.episode.watched_at === b.episode.watched_at &&
    a.episode.title === b.episode.title &&
    a.episode.air_date === b.episode.air_date &&
    a.episode.still_path === b.episode.still_path &&
    a.episode.season === b.episode.season &&
    a.episode.number === b.episode.number,
);
