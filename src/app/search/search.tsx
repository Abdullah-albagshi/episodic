"use client";

import { CheckCircle2, Film, KeyRound, Loader2, PlusCircle, Search, Tv, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Poster } from "@/components/media";
import { ScreenTitle } from "@/components/PageHeader";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { EmptyState, ErrorState, RowSkeleton, SkeletonList } from "@/components/States";
import { haptic } from "@/lib/haptics";
import { useAddShow, useRemoveShow, useShows, useTmdbSearch } from "@/lib/queries";
import { useHasTmdbKey } from "@/lib/store";
import type { TmdbSearchResult } from "@/lib/tmdb";
import { toast } from "@/lib/toast";
import type { MediaType, Show } from "@/lib/types";

function SearchResults({
  mediaType,
  query,
  hasKey,
  inLibrary,
}: {
  mediaType: MediaType;
  query: string;
  hasKey: boolean;
  inLibrary: Set<string>;
}) {
  const { t } = useTranslation();
  const addShow = useAddShow();
  const removeShow = useRemoveShow();
  const { data: results, isFetching, isError, error, refetch } = useTmdbSearch(query, hasKey, mediaType);

  function onAdd(r: TmdbSearchResult) {
    const show: Show = {
      id: r.id,
      title: r.name,
      poster_path: r.poster_path,
      overview: r.overview,
      first_air_date: r.first_air_date,
      status: "watching",
      added_at: 0, // set when saved (useAddShow)
      source: "manual",
      media_type: mediaType,
      watched_at: null,
    };
    addShow.mutate(
      { show },
      {
        onSuccess: () =>
          toast.undo(t("toast.added", { title: r.name }), () => removeShow.mutate({ id: r.id, mediaType })),
        onError: (e) => toast.error(t("toast.addFailed"), e),
      },
    );
  }

  if (!hasKey) {
    return (
      <EmptyState
        icon={KeyRound}
        title={t("search.noKeyTitle")}
        subtitle={t("search.noKeySubtitle")}
      />
    );
  }
  if (isError) return <ErrorState title={t("search.errorTitle")} error={error} onRetry={() => refetch()} />;
  if (!query.trim()) {
    return (
      <EmptyState
        icon={mediaType === "movie" ? Film : Tv}
        title={mediaType === "movie" ? t("search.findMovie") : t("search.findShow")}
        subtitle={t("search.hint")}
      />
    );
  }
  if (isFetching && !results) return <SkeletonList count={6} render={() => <RowSkeleton />} />;
  if (results && results.length === 0 && !isFetching) {
    return <EmptyState icon={Search} title={t("search.noResults")} subtitle={t("search.nothingFor", { query })} />;
  }

  return (
    <ul className="grid gap-3">
      {(results ?? []).map((item, i) => {
        const added = inLibrary.has(`${mediaType}:${item.id}`);
        const isAdding =
          addShow.isPending && addShow.variables?.show.id === item.id && addShow.variables?.show.media_type === mediaType;
        const year = item.first_air_date?.slice(0, 4);
        return (
          <li
            key={`${mediaType}:${item.id}`}
            className="ep-fade-in flex overflow-hidden rounded-3xl border border-foreground/5 bg-card"
            style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}
          >
            <Link
              href={mediaType === "movie" ? `/movie?id=${item.id}` : `/show?id=${item.id}`}
              className="flex min-w-0 flex-1 transition-transform active:scale-[0.98]"
            >
              <Poster path={item.poster_path} size="w185" title={item.name} className="h-24 w-16 shrink-0" />
              <div className="min-w-0 flex-1 p-3">
                <p className="truncate font-semibold" dir="auto">
                  {item.name}
                  {year && <span className="font-normal text-muted-foreground"> · {year}</span>}
                </p>
                <p className="mt-1 line-clamp-3 text-xs text-muted-foreground" dir="auto">
                  {item.overview || t("search.noDescription")}
                </p>
              </div>
            </Link>
            <button
              type="button"
              disabled={added || isAdding}
              onClick={() => {
                haptic("success");
                onAdd(item);
              }}
              aria-label={added ? t("search.inLibrary", { title: item.name }) : t("search.add", { title: item.name })}
              className="grid place-items-center px-4 transition-transform active:scale-90"
            >
              {isAdding ? (
                <Loader2 className="size-6 animate-spin text-primary" />
              ) : added ? (
                <CheckCircle2 className="ep-pop size-7 fill-success text-background" />
              ) : (
                <PlusCircle className="size-7 fill-primary text-background" />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default function SearchScreen() {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [mediaType, setMediaType] = useState<MediaType>("tv");
  const hasKey = useHasTmdbKey();
  const { data: shows } = useShows();
  const inLibrary = useMemo(() => new Set((shows ?? []).map((s) => `${s.media_type ?? "tv"}:${s.id}`)), [shows]);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(query), 400);
    return () => clearTimeout(id);
  }, [query]);

  const tabs = useMemo(
    () => [
      { key: "tv" as const, label: t("search.shows") },
      { key: "movie" as const, label: t("search.movies") },
    ],
    [t],
  );

  return (
    <div>
      <ScreenTitle title={t("search.title")} subtitle={t("search.subtitle")} />
      <div className="sticky top-0 z-20 bg-background/95 px-4 pt-[env(safe-area-inset-top)] pb-2 backdrop-blur-md">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setDebounced(query);
            (document.activeElement as HTMLElement | null)?.blur();
          }}
          className="group flex items-center gap-2 rounded-2xl border border-foreground/5 bg-card px-3 focus-within:border-primary/60"
        >
          <Search className="size-[18px] text-muted-foreground group-focus-within:text-tab-active" />
          <input
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={mediaType === "movie" ? t("search.placeholderMovies") : t("search.placeholder")}
            autoCorrect="off"
            autoCapitalize="none"
            className="h-12 flex-1 bg-transparent outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              aria-label={t("search.clear")}
              onClick={() => {
                setQuery("");
                setDebounced("");
              }}
              className="text-muted-foreground/80 active:opacity-60"
            >
              <XCircle className="size-[18px]" />
            </button>
          )}
        </form>
        <SegmentedTabs tabs={tabs} value={mediaType} onChange={setMediaType} variant="segmented" className="mt-3" />
      </div>
      <div className="px-4 pt-2 pb-4">
        {/* Both stay mounted so switching keeps each list and its results. */}
        <div hidden={mediaType !== "tv"}>
          <SearchResults mediaType="tv" query={debounced} hasKey={hasKey} inLibrary={inLibrary} />
        </div>
        <div hidden={mediaType !== "movie"}>
          <SearchResults mediaType="movie" query={debounced} hasKey={hasKey} inLibrary={inLibrary} />
        </div>
      </div>
    </div>
  );
}
