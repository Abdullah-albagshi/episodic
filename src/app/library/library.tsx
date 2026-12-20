"use client";

import { Check, ChevronDown, ChevronRight, Grid3x3, Library, List, MoreHorizontal, Rows3, Search, SlidersHorizontal, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { EpisodeProgressCard, episodeLabel, Poster, ProgressBar } from "@/components/media";
import { ScreenTitle } from "@/components/PageHeader";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { Sheet } from "@/components/Sheet";
import { EmptyState, ErrorState, PosterGridSkeleton, ProgressCardSkeleton, RowSkeleton, SkeletonList } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useLibraryOverview, useToggleEpisode } from "@/lib/queries";
import { matches } from "@/lib/search";
import { useAppStore, type LibraryFilter, type LibraryView } from "@/lib/store";
import { toast } from "@/lib/toast";
import { SHOW_STATUSES, type LibraryEntry } from "@/lib/types";
import { cn } from "@/lib/utils";

const FILTERS: LibraryFilter[] = ["all", ...SHOW_STATUSES];
type MediaFilter = "all" | "tv" | "movie";

const pad = (n: number) => String(n).padStart(2, "0");
const hrefFor = (e: LibraryEntry) => (e.show.media_type === "movie" ? `/movie?id=${e.show.id}` : `/show?id=${e.show.id}`);

/** Poster tile used by the grid layout, with a thin progress strip. */
function GridItem({ entry }: { entry: LibraryEntry }) {
  const { watchedCount, totalCount } = entry;
  const pct = totalCount > 0 ? Math.min(1, watchedCount / totalCount) : 0;
  return (
    <Link href={hrefFor(entry)} aria-label={entry.show.title} className="block transition-transform active:scale-95 [content-visibility:auto] [contain-intrinsic-size:auto_220px]">
      <div className="relative overflow-hidden rounded-2xl border border-foreground/5">
        <Poster path={entry.show.poster_path} title={entry.show.title} className="aspect-[2/3] w-full" />
        {totalCount > 0 && entry.show.media_type !== "movie" && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-black/50">
            <div className={cn("h-full", pct >= 1 ? "bg-success" : "bg-primary")} style={{ width: `${pct * 100}%` }} />
          </div>
        )}
        {entry.next && (
          <span className="absolute end-1.5 top-1.5 rounded-full bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
            {totalCount - watchedCount}
          </span>
        )}
      </div>
      <p className="mt-1.5 truncate text-xs font-medium" dir="auto">
        {entry.show.title}
      </p>
    </Link>
  );
}

/** Dense single-line row used by the compact layout. */
function CompactRow({ entry }: { entry: LibraryEntry }) {
  const { show, next, watchedCount, totalCount } = entry;
  return (
    <Link href={hrefFor(entry)} className="flex items-center gap-3 py-2.5 active:opacity-70 [content-visibility:auto] [contain-intrinsic-size:auto_74px]">
      <Poster path={show.poster_path} size="w185" title={show.title} className="h-[54px] w-9 shrink-0 rounded-md" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" dir="auto">
          {show.title}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {next ? <span dir="ltr">{`S${pad(next.season)}·E${pad(next.number)} · `}</span> : ""}
          {watchedCount}/{totalCount}
        </p>
        <ProgressBar value={watchedCount} total={totalCount} className="mt-1.5" />
      </div>
      <ChevronRight className="size-4 text-muted-foreground rtl:rotate-180" />
    </Link>
  );
}

function LibraryList({
  entries,
  allEntries,
  view,
  onMarkWatched,
  markingShowId,
}: {
  entries: LibraryEntry[];
  allEntries: LibraryEntry[];
  view: LibraryView;
  onMarkWatched: (entry: LibraryEntry) => void;
  markingShowId: number | null;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  if (entries.length === 0) {
    const none = allEntries.length === 0;
    return (
      <EmptyState
        icon={Library}
        title={none ? t("library.emptyTitle") : t("library.emptyFilterTitle")}
        subtitle={none ? t("library.emptySubtitle") : t("library.emptyFilterSubtitle")}
        action={
          none ? (
            <Button asChild className="h-12 w-full rounded-xl">
              <Link href="/search">
                <Search /> {t("tabs.search")}
              </Link>
            </Button>
          ) : undefined
        }
      />
    );
  }
  if (view === "grid") {
    return (
      <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4">
        {entries.map((e) => (
          <GridItem key={`${e.show.media_type}:${e.show.id}`} entry={e} />
        ))}
      </div>
    );
  }
  if (view === "compact") {
    return (
      <div className="divide-y divide-white/5">
        {entries.map((e) => (
          <CompactRow key={`${e.show.media_type}:${e.show.id}`} entry={e} />
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      {entries.map((entry) => (
        <div key={`${entry.show.media_type}:${entry.show.id}`} className="[content-visibility:auto] [contain-intrinsic-size:auto_160px]">
          <EpisodeProgressCard
            show={entry.show}
            next={entry.next}
            watchedCount={entry.watchedCount}
            totalCount={entry.totalCount}
            onOpen={() => router.push(hrefFor(entry))}
            onMarkWatched={entry.next ? () => onMarkWatched(entry) : undefined}
            marking={markingShowId === entry.show.id}
          />
        </div>
      ))}
    </div>
  );
}

export default function LibraryScreen() {
  const { t } = useTranslation();
  const { data: entries, isLoading, isError, error, refetch } = useLibraryOverview();
  const toggleEpisode = useToggleEpisode();
  const filter = useAppStore((s) => s.libraryFilter);
  const setFilter = useAppStore((s) => s.setLibraryFilter);
  const view = useAppStore((s) => s.libraryView);
  const setView = useAppStore((s) => s.setLibraryView);
  const [filterOpen, setFilterOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");
  const [query, setQuery] = useState("");

  const labels: Record<LibraryFilter, string> = useMemo(
    () => ({
      all: t("library.filterAll"),
      watching: t("status.watching"),
      plan: t("library.filterPlan"),
      paused: t("status.paused"),
      completed: t("status.completed"),
      dropped: t("status.dropped"),
    }),
    [t],
  );

  const counts = useMemo(() => {
    const c: Record<LibraryFilter, number> = { all: entries?.length ?? 0, watching: 0, plan: 0, paused: 0, completed: 0, dropped: 0 };
    for (const e of entries ?? []) c[e.show.status] += 1;
    return c;
  }, [entries]);

  const visible = useMemo(() => {
    let list = entries ?? [];
    if (filter !== "all") list = list.filter((e) => e.show.status === filter);
    if (mediaFilter !== "all") list = list.filter((e) => (e.show.media_type ?? "tv") === mediaFilter);
    if (query.trim()) list = list.filter((e) => matches(query, [e.show.title]));
    return list;
  }, [entries, filter, mediaFilter, query]);

  function markWatched(entry: LibraryEntry) {
    if (!entry.next) return;
    const target = { showId: entry.show.id, season: entry.next.season, number: entry.next.number };
    toggleEpisode.mutate(
      { ...target, watched: true },
      {
        onSuccess: () =>
          toast.undo(t("toast.marked", { episode: episodeLabel(target.season, target.number) }), () =>
            toggleEpisode.mutate({ ...target, watched: false }),
          entry.show.title),
        onError: (e) => toast.error(t("toast.saveFailed"), e),
      },
    );
  }

  const mediaTabs = useMemo(
    () => [
      { key: "all" as const, label: t("library.filterAll") },
      { key: "tv" as const, label: t("library.tv") },
      { key: "movie" as const, label: t("library.movies") },
    ],
    [t],
  );
  const views: { view: LibraryView; label: string; icon: typeof List }[] = [
    { view: "list", label: t("library.viewList"), icon: List },
    { view: "compact", label: t("library.viewCompact"), icon: Rows3 },
    { view: "grid", label: t("library.viewGrid"), icon: Grid3x3 },
  ];

  return (
    <div>
      <ScreenTitle title={t("library.title")} subtitle={t("library.subtitle")} />

      <div className="mb-3 flex items-center gap-2 px-4">
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          className="flex h-9 shrink-0 items-center gap-2 rounded-full border border-foreground/5 bg-card ps-3 pe-2.5 font-medium transition-transform active:scale-95"
        >
          <SlidersHorizontal className="size-4" />
          {labels[filter]}
          {counts[filter] > 0 && ` · ${counts[filter]}`}
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
        <label className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-full border border-foreground/5 bg-card px-3 focus-within:border-primary/60">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("library.find")}
            aria-label={t("library.find")}
            className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button type="button" aria-label={t("search.clear")} onClick={() => setQuery("")}>
              <XCircle className="size-4 text-muted-foreground/80" />
            </button>
          )}
        </label>
        <button
          type="button"
          aria-label={t("library.view")}
          onClick={() => setViewOpen(true)}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-card active:opacity-70"
        >
          <MoreHorizontal className="size-[18px]" />
        </button>
      </div>

      <SegmentedTabs tabs={mediaTabs} value={mediaFilter} onChange={setMediaFilter} variant="segmented" className="mx-4 mb-3" />

      <div className="px-4 pb-4">
        {isError && !entries ? (
          <ErrorState title={t("library.errorTitle")} error={error} onRetry={() => refetch()} />
        ) : isLoading || !entries ? (
          view === "grid" ? (
            <PosterGridSkeleton />
          ) : view === "compact" ? (
            <SkeletonList count={8} render={() => <RowSkeleton />} />
          ) : (
            <SkeletonList count={4} render={() => <ProgressCardSkeleton />} />
          )
        ) : (
          <LibraryList
            entries={visible}
            allEntries={entries}
            view={view}
            onMarkWatched={markWatched}
            markingShowId={toggleEpisode.isPending && toggleEpisode.variables ? toggleEpisode.variables.showId : null}
          />
        )}
      </div>

      <Sheet open={filterOpen} onOpenChange={setFilterOpen} title={t("library.filterTitle")}>
        <div className="grid gap-1">
          {FILTERS.map((f) => {
            const active = f === filter;
            return (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setFilter(f);
                  setFilterOpen(false);
                }}
                className={cn("flex h-12 items-center justify-between rounded-xl px-3", active ? "bg-primary/15" : "active:bg-secondary")}
              >
                <span className={cn("font-medium", active && "text-primary")}>{labels[f]}</span>
                <span className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground">{counts[f]}</span>
                  {active && <Check className="size-[18px] text-primary" />}
                </span>
              </button>
            );
          })}
        </div>
      </Sheet>

      <Sheet open={viewOpen} onOpenChange={setViewOpen} title={t("library.view")}>
        <div className="grid gap-1">
          {views.map(({ view: v, label, icon: Icon }) => {
            const active = v === view;
            return (
              <button
                key={v}
                type="button"
                onClick={() => {
                  setView(v);
                  setViewOpen(false);
                }}
                className={cn("flex h-12 items-center gap-3 rounded-xl px-3", active ? "bg-primary/15" : "active:bg-secondary")}
              >
                <Icon className={cn("size-[18px]", active ? "text-primary" : "text-muted-foreground")} />
                <span className={cn("flex-1 text-start font-medium", active && "text-primary")}>{label}</span>
                {active && <Check className="size-[18px] text-primary" />}
              </button>
            );
          })}
        </div>
      </Sheet>
    </div>
  );
}
