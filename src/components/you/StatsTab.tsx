"use client";

import { BarChart3, CheckCheck, Clock, Layers, PlayCircle, Tv, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Poster } from "@/components/media";
import { EmptyState, ErrorState, Shimmer } from "@/components/States";
import { formatMonthYear } from "@/lib/dates";
import { useStats } from "@/lib/queries";
import { SHOW_STATUSES, type ShowStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_DOT: Record<ShowStatus, string> = {
  watching: "bg-primary",
  plan: "bg-warning",
  paused: "bg-info",
  completed: "bg-success",
  dropped: "bg-muted-foreground",
};

function StatCard({ icon: Icon, value, label, tint }: { icon: LucideIcon; value: string; label: string; tint: string }) {
  return (
    <div className="rounded-3xl border border-foreground/5 bg-card p-4">
      <span className="mb-3 grid size-9 place-items-center rounded-xl" style={{ backgroundColor: `color-mix(in oklab, ${tint} 14%, transparent)`, color: tint }}>
        <Icon className="size-[18px]" />
      </span>
      <p className="text-2xl font-bold tabular-nums">{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function TimeSegment({ value, unit }: { value: number; unit: string }) {
  return (
    <div className="flex-1 text-center">
      <p className="text-3xl font-bold tabular-nums">{value}</p>
      <p className="mt-1 text-xs tracking-wide text-muted-foreground uppercase">{unit}</p>
    </div>
  );
}

export function StatsTab() {
  const { t } = useTranslation();
  const { data: stats, isLoading, isError, error, refetch } = useStats();
  const n = (v: number) => v.toLocaleString("en-US");

  if (isLoading) {
    return (
      <div className="grid gap-4 p-4 pt-2" role="status" aria-label="Loading">
        <Shimmer className="h-[150px] rounded-3xl" />
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Shimmer key={i} className="h-28 rounded-3xl" />
          ))}
        </div>
        <Shimmer className="h-44 rounded-3xl" />
      </div>
    );
  }
  if (isError) return <ErrorState title={t("you.errorTitle")} error={error} onRetry={() => refetch()} />;
  if (!stats || stats.totalShows === 0) {
    return <EmptyState icon={BarChart3} title={t("you.noStatsTitle")} subtitle={t("you.noStatsSubtitle")} />;
  }

  return (
    <div className="ep-fade-in grid gap-4 p-4 pt-2">
      <section className="rounded-3xl border border-foreground/5 bg-card p-5">
        <h3 className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <Clock className="size-4 text-primary" /> {t("you.watchTime")}
        </h3>
        <div className="flex">
          <TimeSegment value={stats.watchTime.months} unit={t("you.months")} />
          <span className="w-px bg-secondary" />
          <TimeSegment value={stats.watchTime.days} unit={t("you.days")} />
          <span className="w-px bg-secondary" />
          <TimeSegment value={stats.watchTime.hours} unit={t("you.hours")} />
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          {t(stats.watchTime.estimated ? "you.hoursAcrossEstimated" : "you.hoursAcross", {
            hours: n(stats.watchTime.totalHours),
            episodes: n(stats.episodesWatched),
          })}
        </p>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <StatCard icon={CheckCheck} value={n(stats.episodesWatched)} label={t("you.episodesWatched")} tint="var(--primary)" />
        <StatCard icon={Tv} value={n(stats.totalShows)} label={t("you.showsTracked")} tint="var(--success)" />
        <StatCard icon={Layers} value={n(stats.seasonsCompleted)} label={t("you.seasonsCompleted")} tint="var(--warning)" />
        <StatCard icon={PlayCircle} value={n(stats.showsByStatus.watching)} label={t("you.currentlyWatching")} tint="var(--highlight)" />
      </div>

      <section className="rounded-3xl border border-foreground/5 bg-card p-4">
        <h3 className="mb-3 font-semibold">{t("you.libraryBreakdown")}</h3>
        <ul className="grid gap-2.5">
          {SHOW_STATUSES.map((s) => (
            <li key={s} className="flex items-center justify-between">
              <span className="flex items-center gap-2.5 text-muted-foreground">
                <span className={cn("size-2.5 rounded-full", STATUS_DOT[s])} />
                {t(`status.${s}`)}
              </span>
              <span className="font-semibold tabular-nums">{stats.showsByStatus[s]}</span>
            </li>
          ))}
        </ul>
      </section>

      {stats.topShow && (
        <section className="rounded-3xl border border-foreground/5 bg-card p-4">
          <h3 className="mb-3 font-semibold">{t("you.mostWatched")}</h3>
          <div className="flex items-center gap-3">
            <Poster path={stats.topShow.poster_path} size="w185" title={stats.topShow.title} className="h-20 w-14 rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 font-semibold" dir="auto">
                {stats.topShow.title}
              </p>
              <p className="mt-1 text-sm text-primary">{t("you.topShowEpisodes", { count: stats.topShow.watched })}</p>
            </div>
          </div>
        </section>
      )}

      {stats.memberSince && (
        <p className="mb-2 text-center text-xs text-muted-foreground">
          {t("you.trackingSince", { date: formatMonthYear(stats.memberSince) })}
        </p>
      )}
    </div>
  );
}
