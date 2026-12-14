import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  LibraryCompactRow,
  LibraryFilterDrawer,
  LibraryGridItem,
  LibraryOptionsMenu,
} from "../../components/library";
import { FadeIn, PressableScale } from "../../components/motion";
import {
  Button,
  CompactRowSkeleton,
  EmptyState,
  EpisodeProgressCard,
  ErrorState,
  errorMessage,
  PosterGridSkeleton,
  ProgressCardSkeleton,
  ScreenTitle,
  SkeletonList,
  SwipeTabs,
} from "../../components/ui";
import { useLibraryOverview, useToggleEpisode } from "../../lib/queries";
import { useAppStore, type LibraryFilter, type LibraryView } from "../../lib/store";
import { SHOW_STATUSES, type LibraryEntry } from "../../lib/types";

const FILTERS: LibraryFilter[] = ["all", ...SHOW_STATUSES];
const MEDIA_TABS = [
  { key: "all" as const, label: "All" },
  { key: "tv" as const, label: "TV" },
  { key: "movie" as const, label: "Movies" },
];
type MediaFilter = (typeof MEDIA_TABS)[number]["key"];

function LibraryList({
  entries,
  allEntries,
  view,
  isLoading,
  isError,
  error,
  onRetry,
  onOpen,
  onMarkWatched,
  markingShowId,
}: {
  entries: LibraryEntry[];
  allEntries: LibraryEntry[];
  view: LibraryView;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  onOpen: (entry: LibraryEntry) => void;
  onMarkWatched: (entry: LibraryEntry) => void;
  markingShowId: number | null;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const gridColumns = width < 520 ? 3 : width < 820 ? 4 : 6;
  const numColumns = view === "grid" ? gridColumns : 1;

  if (isError && allEntries.length === 0) {
    return (
      <ErrorState
        title={t("library.errorTitle")}
        message={errorMessage(error)}
        onRetry={onRetry}
        retryLabel={t("common.tryAgain")}
      />
    );
  }
  if (isLoading) {
    if (view === "grid") return <PosterGridSkeleton columns={gridColumns} rows={4} />;
    if (view === "compact")
      return (
        <SkeletonList count={9} gap={0} padding={16} render={() => <CompactRowSkeleton />} />
      );
    return <SkeletonList count={4} render={() => <ProgressCardSkeleton />} />;
  }
  if (entries.length === 0) {
    return (
      <EmptyState
        icon="albums-outline"
        title={
          allEntries.length === 0
            ? t("library.emptyTitle")
            : t("library.emptyFilterTitle")
        }
        subtitle={
          allEntries.length === 0
            ? t("library.emptySubtitle")
            : t("library.emptyFilterSubtitle")
        }
        action={
          allEntries.length === 0 ? (
            <Button
              label={t("tabs.search")}
              icon="search"
              onPress={() => router.push("/search")}
            />
          ) : undefined
        }
      />
    );
  }

  return (
    <FlatList
      key={`${view}:${numColumns}`}
      showsVerticalScrollIndicator={false}
      data={entries}
      numColumns={numColumns}
      keyExtractor={(e) => `${e.show.media_type ?? "tv"}:${e.show.id}`}
      columnWrapperStyle={
        view === "grid" ? { gap: 12, paddingHorizontal: 16 } : undefined
      }
      contentContainerStyle={
        view === "grid"
          ? { gap: 16, paddingVertical: 8 }
          : view === "list"
            ? { padding: 16, gap: 12 }
            : { paddingHorizontal: 16, paddingVertical: 4 }
      }
      renderItem={({ item: entry, index }) => {
        switch (view) {
          case "grid":
            return (
              <LibraryGridItem
                entry={entry}
                columns={numColumns}
                onPress={() => onOpen(entry)}
              />
            );
          case "compact":
            return (
              <LibraryCompactRow
                entry={entry}
                onPress={() => onOpen(entry)}
              />
            );
          case "list":
          default:
            return (
              <FadeIn index={index}>
              <EpisodeProgressCard
                show={entry.show}
                next={entry.next}
                watchedCount={entry.watchedCount}
                totalCount={entry.totalCount}
                onPress={() => onOpen(entry)}
                onMarkWatched={
                  entry.next ? () => onMarkWatched(entry) : undefined
                }
                marking={markingShowId === entry.show.id}
              />
              </FadeIn>
            );
        }
      }}
    />
  );
}

export default function LibraryScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const {
    data: entries,
    isLoading,
    isError,
    error,
    refetch,
  } = useLibraryOverview();
  const toggleEpisode = useToggleEpisode();
  const filter = useAppStore((s) => s.libraryFilter);
  const setFilter = useAppStore((s) => s.setLibraryFilter);
  const view = useAppStore((s) => s.libraryView);
  const setView = useAppStore((s) => s.setLibraryView);
  const [filterOpen, setFilterOpen] = useState(false);
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");

  const FILTER_LABELS: Record<LibraryFilter, string> = useMemo(
    () => ({
      all: t("library.filterAll"),
      watching: t("status.watching"),
      plan: t("library.filterPlan"),
      paused: t("status.paused"),
      completed: t("status.completed"),
      dropped: t("status.dropped"),
    }),
    [t]
  );

  const byStatus = useMemo(() => {
    if (!entries) return [];
    return filter === "all"
      ? entries
      : entries.filter((e) => e.show.status === filter);
  }, [entries, filter]);

  const pages = useMemo(() => {
    const all = byStatus;
    const tv = byStatus.filter((e) => (e.show.media_type ?? "tv") === "tv");
    const movie = byStatus.filter((e) => e.show.media_type === "movie");
    return { all, tv, movie };
  }, [byStatus]);

  const counts = useMemo(() => {
    const c: Record<LibraryFilter, number> = {
      all: entries?.length ?? 0,
      watching: 0,
      plan: 0,
      paused: 0,
      completed: 0,
      dropped: 0,
    };
    for (const e of entries ?? []) c[e.show.status] += 1;
    return c;
  }, [entries]);

  function openShow(entry: LibraryEntry) {
    if (entry.show.media_type === "movie") {
      router.push(`/movie/${entry.show.id}`);
    } else {
      router.push(`/show/${entry.show.id}`);
    }
  }

  function markWatched(entry: LibraryEntry) {
    if (!entry.next) return;
    toggleEpisode.mutate({
      showId: entry.show.id,
      season: entry.next.season,
      number: entry.next.number,
      watched: true,
    });
  }

  const listProps = {
    allEntries: entries ?? [],
    view,
    isLoading: isLoading || !entries,
    isError,
    error,
    onRetry: () => refetch(),
    onOpen: openShow,
    onMarkWatched: markWatched,
    markingShowId:
      toggleEpisode.isPending && toggleEpisode.variables
        ? toggleEpisode.variables.showId
        : null,
  } as const;

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={["top"]}>
      <ScreenTitle title={t("library.title")} subtitle={t("library.subtitle")} />

      <View className="flex-row items-center justify-between px-4 mb-3">
        <PressableScale
          onPress={() => setFilterOpen(true)}
          hapticKind="selection"
          accessibilityRole="button"
          className="flex-row items-center gap-2 h-9 pl-3 pr-2.5 rounded-full bg-surface border border-white/5"
        >
          <Ionicons name="options-outline" size={16} color="#f2f2f7" />
          <Text className="text-text font-medium">
            {FILTER_LABELS[filter]}
            {counts[filter] > 0 ? ` · ${counts[filter]}` : ""}
          </Text>
          <Ionicons name="chevron-down" size={14} color="#9a9ab0" />
        </PressableScale>
        <LibraryOptionsMenu value={view} onChange={setView} />
      </View>

      <LibraryFilterDrawer
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        value={filter}
        filters={FILTERS}
        labels={FILTER_LABELS}
        counts={counts}
        onChange={setFilter}
      />

      <SwipeTabs
        tabs={MEDIA_TABS}
        value={mediaFilter}
        onChange={setMediaFilter}
        variant="segmented"
        tabBarClassName="px-4 mb-2"
      >
        <LibraryList entries={pages.all} {...listProps} />
        <LibraryList entries={pages.tv} {...listProps} />
        <LibraryList entries={pages.movie} {...listProps} />
      </SwipeTabs>
    </SafeAreaView>
  );
}
