"use client";

import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Poster } from "@/components/media";
import { ScreenTitle, SectionHeader } from "@/components/PageHeader";
import { EmptyState, ErrorState, RowSkeleton, SkeletonList } from "@/components/States";
import { formatMonthShort, formatShortWeekdayDate } from "@/lib/dates";
import { isEpisodeReleased } from "@/lib/episodes";
import { useUpcoming } from "@/lib/queries";
import type { Episode, Show } from "@/lib/types";
import { cn } from "@/lib/utils";

type Row = { show: Show; episode: Episode };

const DAY_MS = 86_400_000;
const BUCKETS = ["lastWeek", "today", "tomorrow", "thisWeek", "thisMonth", "thisYear", "later"] as const;
type Bucket = (typeof BUCKETS)[number];

function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function bucketFor(airDate: string, now: Date): Bucket | null {
  const day = startOfLocalDay(new Date(airDate + "T00:00:00"));
  const today = startOfLocalDay(now);
  const tomorrow = today + DAY_MS;
  const lastWeek = today - 7 * DAY_MS;
  const daysToNextMonday = (8 - now.getDay()) % 7 || 7;
  const endOfWeek = today + daysToNextMonday * DAY_MS;
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  const endOfYear = new Date(now.getFullYear() + 1, 0, 1).getTime();

  if (day < today) return day >= lastWeek ? "lastWeek" : null;
  if (day === today) return "today";
  if (day === tomorrow) return "tomorrow";
  if (day < endOfWeek) return "thisWeek";
  if (day < endOfMonth) return "thisMonth";
  if (day < endOfYear) return "thisYear";
  return "later";
}

export default function UpcomingScreen() {
  const { t } = useTranslation();
  const { data: rows, isLoading, isError, error, refetch } = useUpcoming();

  const { sections, todayYmd } = useMemo(() => {
    const now = new Date();
    const p = (x: number) => String(x).padStart(2, "0");
    const todayYmd = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
    if (!rows) return { sections: [], todayYmd };
    const map = new Map<Bucket, Row[]>();
    for (const row of rows) {
      if (!row.episode.air_date) continue;
      const bucket = bucketFor(row.episode.air_date, now);
      if (!bucket) continue;
      const list = map.get(bucket);
      if (list) list.push(row);
      else map.set(bucket, [row]);
    }
    return { sections: BUCKETS.filter((b) => map.has(b)).map((b) => ({ key: b, data: map.get(b)! })), todayYmd };
  }, [rows]);

  return (
    <div>
      <ScreenTitle title={t("upcoming.title")} subtitle={t("upcoming.subtitle")} />
      <div className="px-4 pb-4">
        {isLoading ? (
          <SkeletonList count={6} render={() => <RowSkeleton />} />
        ) : isError ? (
          <ErrorState title={t("upcoming.errorTitle")} error={error} onRetry={() => refetch()} />
        ) : sections.length === 0 ? (
          <EmptyState icon={CalendarDays} title={t("upcoming.emptyTitle")} subtitle={t("upcoming.emptySubtitle")} />
        ) : (
          <div className="grid gap-2.5">
            {sections.map((section) => (
              <section key={section.key} className="grid gap-2.5">
                <SectionHeader title={t(`upcoming.buckets.${section.key}`)} count={section.data.length} />
                {section.data.map((item, i) => {
                  const air = item.episode.air_date!;
                  const today = air === todayYmd;
                  const fresh = item.episode.watched_at == null && item.episode.season > 0 && isEpisodeReleased(item.episode);
                  return (
                    <Link
                      key={`${item.show.id}:${item.episode.season}:${item.episode.number}`}
                      href={`/show?id=${item.show.id}`}
                      className="ep-fade-in flex items-center overflow-hidden rounded-3xl border border-foreground/5 bg-card transition-transform active:scale-[0.98]"
                      style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}
                    >
                      <Poster path={item.show.poster_path} size="w185" title={item.show.title} className="h-[88px] w-[60px] shrink-0" />
                      <div className="min-w-0 flex-1 px-3 py-2">
                        <p className="flex items-center gap-2">
                          <span className="truncate text-[15px] font-bold" dir="auto">
                            {item.show.title}
                          </span>
                          {fresh && (
                            <span className="shrink-0 rounded-full bg-highlight/20 px-1.5 text-[10px] leading-[18px] font-bold text-highlight uppercase">
                              {t("upcoming.new")}
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-[13px] font-semibold text-primary">
                          <span dir="ltr">
                            S{item.episode.season} · E{item.episode.number}
                          </span>
                          {item.episode.title && (
                            <span className="font-normal text-muted-foreground" dir="auto">
                              {"  "}
                              {item.episode.title}
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">{formatShortWeekdayDate(air)}</p>
                      </div>
                      <div
                        className={cn(
                          "me-3 grid h-14 w-[52px] shrink-0 place-content-center rounded-2xl text-center",
                          today ? "bg-primary text-primary-foreground" : "bg-secondary",
                        )}
                      >
                        <span className={cn("text-[10px] font-bold uppercase", !today && "text-muted-foreground")}>{formatMonthShort(air)}</span>
                        <span className="text-xl leading-6 font-extrabold">{new Date(air + "T00:00:00").getDate()}</span>
                      </div>
                    </Link>
                  );
                })}
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
