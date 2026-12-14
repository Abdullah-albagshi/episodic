import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, View } from "react-native";
import {
  CollapsibleDetail,
  DetailHeroSkeletonLayout,
} from "../../components/detail/CollapsibleDetail";
import {
  AddButton,
  DetailHero,
  DetailHeroSkeleton,
  StatusButton,
  WatchProgress,
} from "../../components/detail/DetailHero";
import {
  EpisodeRow,
  SeasonHeader,
  type EpisodeSection,
} from "../../components/show/ShowEpisodesTab";
import { InfoSkeleton, ShowInfoTab } from "../../components/show/ShowInfoTab";
import { ShowStatusSheet } from "../../components/show/ShowStatusSheet";
import {
  EmptyState,
  EpisodeRowSkeleton,
  ErrorState,
  errorMessage,
  IconButton,
  Skeleton,
} from "../../components/ui";
import { backdropUrl } from "../../lib/tmdb";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  isEpisodeReleased,
  skippedPriorInSeason,
  unreleasedInSeason,
} from "../../lib/episodes";
import {
  useAddShow,
  useEpisodes,
  useMarkEpisodesWatched,
  useRemoveShow,
  useSetShowStatus,
  useShow,
  useToggleEpisode,
  useToggleSeason,
  useTmdbEpisodes,
  useTmdbShowDetail,
} from "../../lib/queries";
import { useAppStore, useHasTmdbKey } from "../../lib/store";
import type { Episode, Show, ShowStatus } from "../../lib/types";
import { confirmAction, confirmSkipEpisodes } from "../../lib/watchConfirm";

type Tab = "info" | "episodes";

type Row =
  | { type: "season"; section: EpisodeSection }
  | { type: "episode"; episode: Episode }
  | { type: "info" }
  | { type: "info-skeleton" }
  | { type: "episode-skeleton"; i: number }
  | { type: "episodes-error" }
  | { type: "episodes-empty" };

export default function ShowDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const showId = Number(id);
  const router = useRouter();
  const { t } = useTranslation();
  const hasKey = useHasTmdbKey();
  const skipEpisodePrompt = useAppStore((s) => s.skipEpisodePrompt);
  const setSkipEpisodePrompt = useAppStore((s) => s.setSkipEpisodePrompt);

  const { data: dbShow, isLoading: showLoading } = useShow(showId);
  const inLibrary = !!dbShow;
  const wantPreviewEps = !showLoading && !dbShow;

  const {
    data: dbEpisodes,
    isLoading: dbEpisodesLoading,
    isError: dbEpisodesError,
    error: dbEpisodesErr,
    refetch: refetchDbEpisodes,
  } = useEpisodes(showId, inLibrary);

  const {
    data: tmdbDetail,
    isLoading: detailLoading,
    isError: detailError,
    error: detailErr,
    refetch: refetchDetail,
  } = useTmdbShowDetail(
    showId,
    Number.isFinite(showId) && showId > 0 && hasKey
  );

  const {
    data: previewEpisodes,
    isLoading: previewEpisodesLoading,
    isError: previewEpisodesError,
    error: previewEpisodesErr,
    refetch: refetchPreviewEpisodes,
  } = useTmdbEpisodes(showId, wantPreviewEps && hasKey);

  const toggleEpisode = useToggleEpisode();
  const markEpisodes = useMarkEpisodesWatched();
  const toggleSeason = useToggleSeason();
  const setStatus = useSetShowStatus();
  const removeShow = useRemoveShow();
  const addShow = useAddShow();

  const [tab, setTab] = useState<Tab>("episodes");
  const [statusOpen, setStatusOpen] = useState(false);
  const [collapseOverrides, setCollapseOverrides] = useState<
    Record<number, boolean>
  >({});

  const show: Show | null = useMemo(() => {
    if (dbShow) return dbShow;
    if (tmdbDetail) {
      return {
        id: tmdbDetail.id,
        title: tmdbDetail.name,
        poster_path: tmdbDetail.poster_path,
        overview: tmdbDetail.overview,
        first_air_date: tmdbDetail.first_air_date,
        status: "watching",
        added_at: 0,
        source: "manual",
        media_type: "tv",
        watched_at: null,
      };
    }
    return null;
  }, [dbShow, tmdbDetail]);

  const episodes = inLibrary ? dbEpisodes ?? [] : previewEpisodes ?? [];
  const episodesLoading = inLibrary ? dbEpisodesLoading : previewEpisodesLoading;
  const episodesError = inLibrary ? dbEpisodesError : previewEpisodesError;
  const episodesErr = inLibrary ? dbEpisodesErr : previewEpisodesErr;
  const refetchEpisodes = inLibrary ? refetchDbEpisodes : refetchPreviewEpisodes;

  const sections: EpisodeSection[] = useMemo(() => {
    const bySeason = new Map<number, Episode[]>();
    for (const e of episodes) {
      if (!bySeason.has(e.season)) bySeason.set(e.season, []);
      bySeason.get(e.season)!.push(e);
    }
    return [...bySeason.entries()]
      .sort((a, b) => {
        if (a[0] === 0) return 1;
        if (b[0] === 0) return -1;
        return a[0] - b[0];
      })
      .map(([season, data]) => {
        const watched = data.filter((e) => e.watched_at != null).length;
        const fullyWatched = data.length > 0 && watched === data.length;
        const collapsed = collapseOverrides[season] ?? fullyWatched;
        return {
          season,
          total: data.length,
          watched,
          collapsed,
          data: collapsed ? [] : data,
        };
      });
  }, [episodes, collapseOverrides]);

  const mainEpisodes = episodes.filter((e) => e.season > 0);
  const totalWatched = mainEpisodes.filter((e) => e.watched_at != null).length;
  const totalMain = mainEpisodes.length;

  async function onToggleEpisode(e: Episode) {
    if (!inLibrary) return;
    const markingWatched = e.watched_at == null;

    if (!markingWatched) {
      toggleEpisode.mutate({
        showId: e.show_id,
        season: e.season,
        number: e.number,
        watched: false,
      });
      return;
    }

    if (!isEpisodeReleased(e)) {
      const ok = await confirmAction(
        "Episode not released",
        "This episode hasn't aired yet. Mark it as watched anyway?",
        "Mark watched"
      );
      if (!ok) return;
    }

    const skipped = skippedPriorInSeason(episodes, e);
    let toMark: { season: number; number: number }[] = [
      { season: e.season, number: e.number },
    ];

    if (skipped.length > 0) {
      if (skipEpisodePrompt === "never") {
        toMark = [
          ...skipped.map((s) => ({ season: s.season, number: s.number })),
          ...toMark,
        ];
      } else {
        const choice = await confirmSkipEpisodes(skipped.length);
        if (choice === "cancel") return;
        if (choice === "yes" || choice === "never") {
          toMark = [
            ...skipped.map((s) => ({ season: s.season, number: s.number })),
            ...toMark,
          ];
          if (choice === "never") void setSkipEpisodePrompt("never");
        }
      }
    }

    if (toMark.length === 1) {
      toggleEpisode.mutate({
        showId: e.show_id,
        season: e.season,
        number: e.number,
        watched: true,
      });
    } else {
      markEpisodes.mutate({ showId: e.show_id, episodes: toMark });
    }
  }

  async function onToggleSeason(section: EpisodeSection) {
    if (!inLibrary) return;
    const allWatched = section.watched === section.total;
    if (!allWatched) {
      const unreleased = unreleasedInSeason(episodes, section.season);
      if (unreleased.length > 0) {
        const ok = await confirmAction(
          "Some episodes aren't released",
          `${unreleased.length} episode${unreleased.length === 1 ? "" : "s"} in this season ${unreleased.length === 1 ? "hasn't" : "haven't"} aired yet. Mark the whole season watched anyway?`,
          "Mark all"
        );
        if (!ok) return;
      }
    }
    toggleSeason.mutate({
      showId,
      season: section.season,
      watched: !allWatched,
    });
  }

  function onAdd() {
    if (!show) return;
    addShow.mutate(
      { show, episodes: previewEpisodes },
      { onError: (e) => Alert.alert("Couldn't add show", errorMessage(e)) }
    );
  }

  function confirmRemove() {
    const doRemove = () =>
      removeShow.mutate(
        { id: showId, mediaType: "tv" },
        {
          onSuccess: () => router.back(),
          onError: (e) => Alert.alert("Couldn't remove show", errorMessage(e)),
        }
      );
    if (typeof window !== "undefined" && window.confirm) {
      if (window.confirm("Remove this show and its watch history?")) doRemove();
    } else {
      Alert.alert("Remove show", "Remove this show and its watch history?", [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: doRemove },
      ]);
    }
  }

  const showTabs = useMemo(
    () => [
      { key: "info" as const, label: t("show.info") },
      { key: "episodes" as const, label: t("show.episodes") },
    ],
    [t]
  );

  const rows: Row[] = useMemo(() => {
    if (tab === "info") {
      return [
        detailLoading && !tmdbDetail ? { type: "info-skeleton" } : { type: "info" },
      ];
    }
    if (episodes.length === 0) {
      if (episodesLoading) {
        return Array.from({ length: 8 }, (_, i) => ({
          type: "episode-skeleton" as const,
          i,
        }));
      }
      return [{ type: episodesError ? "episodes-error" : "episodes-empty" }];
    }
    const out: Row[] = [];
    for (const section of sections) {
      out.push({ type: "season", section });
      if (!section.collapsed) {
        for (const episode of section.data) out.push({ type: "episode", episode });
      }
    }
    return out;
  }, [
    tab,
    detailLoading,
    tmdbDetail,
    episodes.length,
    episodesLoading,
    episodesError,
    sections,
    inLibrary,
    hasKey,
  ]);

  const isEpisodePending = useCallback(
    (item: Episode) =>
      (toggleEpisode.isPending &&
        toggleEpisode.variables?.showId === item.show_id &&
        toggleEpisode.variables?.season === item.season &&
        toggleEpisode.variables?.number === item.number) ||
      (markEpisodes.isPending &&
        markEpisodes.variables?.showId === item.show_id &&
        !!markEpisodes.variables?.episodes.some(
          (x) => x.season === item.season && x.number === item.number
        )),
    [
      toggleEpisode.isPending,
      toggleEpisode.variables,
      markEpisodes.isPending,
      markEpisodes.variables,
    ]
  );

  // Rows are memoized, so they call through a ref to always reach the latest
  // handlers (and the latest episode list they read).
  const handlers = useRef({ onToggleEpisode, onToggleSeason });
  handlers.current = { onToggleEpisode, onToggleSeason };

  if (showLoading || (!dbShow && detailLoading)) {
    return (
      <View className="flex-1 bg-bg">
        <DetailHeroSkeletonLayout>
          <DetailHeroSkeleton withProgress={false} />
          <View className="flex-row px-4 mt-6 gap-6">
            <Skeleton height={16} width={44} radius={6} />
            <Skeleton height={16} width={70} radius={6} />
          </View>
          <View className="mt-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <EpisodeRowSkeleton key={i} />
            ))}
          </View>
        </DetailHeroSkeletonLayout>
        <BackOverlay onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      </View>
    );
  }

  if (!dbShow && (detailError || !hasKey) && !tmdbDetail) {
    return (
      <View className="flex-1 bg-bg">
        <ErrorState
          icon={hasKey ? "cloud-offline-outline" : "key-outline"}
          title="Couldn't load this show"
          message={
            hasKey
              ? errorMessage(detailErr)
              : "Add a TMDB API key in You → Settings to load show details."
          }
          onRetry={hasKey ? () => refetchDetail() : undefined}
        />
        <BackOverlay onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      </View>
    );
  }

  const year = show?.first_air_date?.slice(0, 4);
  const seasons = tmdbDetail?.number_of_seasons;

  const hero = (
    <DetailHero
      posterPath={show?.poster_path ?? null}
      title={show?.title ?? "Show"}
      meta={[
        year,
        seasons ? `${seasons} Season${seasons === 1 ? "" : "s"}` : null,
        tmdbDetail?.status,
      ]}
      rating={
        tmdbDetail
          ? { average: tmdbDetail.vote_average, count: tmdbDetail.vote_count }
          : null
      }
      badge={inLibrary && show?.source === "tvtime" ? t("show.fromTvTime") : null}
    >
      {inLibrary && totalMain > 0 ? (
        <WatchProgress watched={totalWatched} total={totalMain} />
      ) : null}
      <View className="flex-row mt-3">
        {inLibrary && show ? (
          <StatusButton status={show.status} onPress={() => setStatusOpen(true)} />
        ) : (
          <AddButton
            label={addShow.isPending ? t("show.adding") : t("show.addToLibrary")}
            pending={addShow.isPending}
            disabled={!show}
            onPress={onAdd}
          />
        )}
      </View>
    </DetailHero>
  );

  return (
    <View className="flex-1 bg-bg">
      <CollapsibleDetail<Row, Tab>
        title={show?.title ?? ""}
        backdrop={backdropUrl(tmdbDetail?.backdrop_path ?? null)}
        hero={hero}
        tabs={showTabs}
        tab={tab}
        onTabChange={setTab}
        data={rows}
        keyExtractor={(row, i) =>
          row.type === "season"
            ? `s${row.section.season}`
            : row.type === "episode"
              ? `e${row.episode.season}:${row.episode.number}`
              : row.type === "episode-skeleton"
                ? `sk${row.i}`
                : `${row.type}${i}`
        }
        topBarRight={
          inLibrary ? (
            <IconButton
              icon="ellipsis-horizontal"
              label={t("show.status")}
              onPress={() => setStatusOpen(true)}
            />
          ) : null
        }
        renderItem={({ item: row }) => {
          switch (row.type) {
            case "info":
              return <ShowInfoTab detail={tmdbDetail} />;
            case "info-skeleton":
              return <InfoSkeleton />;
            case "episode-skeleton":
              return <EpisodeRowSkeleton />;
            case "episodes-error":
              return (
                <ErrorState
                  compact
                  title="Couldn't load episodes"
                  message={errorMessage(episodesErr)}
                  onRetry={() => refetchEpisodes()}
                />
              );
            case "episodes-empty":
              return (
                <EmptyState
                  compact
                  icon="tv-outline"
                  title="No episodes yet"
                  subtitle={
                    hasKey || inLibrary
                      ? "No episode data is available for this show."
                      : "Add a TMDB API key in You → Settings to load episodes."
                  }
                />
              );
            case "season":
              return (
                <SeasonHeader
                  section={row.section}
                  inLibrary={inLibrary}
                  pending={
                    toggleSeason.isPending &&
                    toggleSeason.variables?.showId === showId &&
                    toggleSeason.variables?.season === row.section.season
                  }
                  onToggleCollapse={() =>
                    setCollapseOverrides((prev) => ({
                      ...prev,
                      [row.section.season]: !row.section.collapsed,
                    }))
                  }
                  onToggleSeason={() => handlers.current.onToggleSeason(row.section)}
                />
              );
            case "episode":
              return (
                <EpisodeRow
                  episode={row.episode}
                  inLibrary={inLibrary}
                  pending={isEpisodePending(row.episode)}
                  onToggle={() => handlers.current.onToggleEpisode(row.episode)}
                />
              );
          }
        }}
      />

      {inLibrary && show ? (
        <ShowStatusSheet
          visible={statusOpen}
          current={show.status}
          onClose={() => setStatusOpen(false)}
          onSelect={(s: ShowStatus) =>
            setStatus.mutate({ id: showId, status: s })
          }
          onRemove={confirmRemove}
        />
      ) : null}
    </View>
  );
}

/** Floating back button for the loading / error states (no top bar yet). */
function BackOverlay({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", top: insets.top + 6, left: 12 }}
    >
      <IconButton icon="chevron-back" label="Back" onPress={onBack} />
    </View>
  );
}
