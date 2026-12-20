"use client";

import { History } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { EpisodeStill, Poster } from "@/components/media";
import { SectionHeader } from "@/components/PageHeader";
import { EmptyState, ErrorState, RowSkeleton, SkeletonList } from "@/components/States";
import { formatDateYmd, formatHistoryDay, historyDayOffset } from "@/lib/dates";
import { useWatchHistory } from "@/lib/queries";
import type { WatchHistoryItem } from "@/lib/types";

/** Days of history drawn at first; more appear as the list scrolls (big TV Time imports). */
const PAGE_DAYS = 30;

export function HistoryTab({ limitDays = PAGE_DAYS, onMore }: { limitDays?: number; onMore?: () => void }) {
  const { t } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useWatchHistory();

  const sections = useMemo(() => {
    if (!data?.length) return [];
    const map = new Map<string, WatchHistoryItem[]>();
    for (const item of data) {
      const key = formatDateYmd(item.watched_at);
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return [...map.entries()].map(([key, rows]) => {
      const offset = historyDayOffset(rows[0].watched_at);
      const title = offset === 0 ? t("you.today") : offset === 1 ? t("you.yesterday") : formatHistoryDay(rows[0].watched_at);
      return { title, key, data: rows };
    });
  }, [data, t]);

  if (isLoading) return <div className="p-4 pt-2"><SkeletonList count={7} render={() => <RowSkeleton />} /></div>;
  if (isError) return <ErrorState title={t("you.historyError")} error={error} onRetry={() => refetch()} />;
  if (!data?.length) return <EmptyState icon={History} title={t("you.historyEmptyTitle")} subtitle={t("you.historyEmptySubtitle")} />;

  const shown = sections.slice(0, limitDays);
  return (
    <div className="grid gap-2 p-4 pt-2">
      {shown.map((section) => (
        <section key={section.key} className="grid gap-2 [content-visibility:auto]">
          <SectionHeader title={section.title} count={section.data.length} />
          {section.data.map((item) => {
            const isMovie = item.media_type === "movie";
            const ep = item.episode;
            return (
              <Link
                key={isMovie ? `m:${item.show.id}:${item.watched_at}` : `t:${item.show.id}:${ep!.season}:${ep!.number}:${item.watched_at}`}
                href={isMovie ? `/movie?id=${item.show.id}` : `/show?id=${item.show.id}`}
                className="flex items-center overflow-hidden rounded-3xl border border-foreground/5 bg-card transition-transform active:scale-[0.98]"
              >
                {isMovie || !ep?.still_path ? (
                  <Poster path={item.show.poster_path} size="w185" title={item.show.title} className="h-20 w-14 shrink-0" />
                ) : (
                  <EpisodeStill path={ep.still_path} className="h-14 w-24 shrink-0" />
                )}
                <div className="min-w-0 flex-1 p-3">
                  <p className="truncate font-semibold" dir="auto">
                    {item.show.title}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-primary">
                    {isMovie ? (
                      t("you.historyMovie")
                    ) : (
                      <>
                        <span dir="ltr">{`S${ep!.season} · E${ep!.number}`}</span>
                        {ep!.title && <span dir="auto">{` · ${ep!.title}`}</span>}
                      </>
                    )}
                  </p>
                </div>
              </Link>
            );
          })}
        </section>
      ))}
      {sections.length > shown.length && onMore && (
        <button type="button" onClick={onMore} className="mx-auto mt-2 rounded-full bg-secondary px-5 py-2.5 text-sm font-semibold active:scale-95">
          {t("you.showMore")}
        </button>
      )}
    </div>
  );
}
