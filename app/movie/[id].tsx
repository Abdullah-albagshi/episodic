import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Animated, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CollapsibleDetail,
  DetailHeroSkeletonLayout,
} from "../../components/detail/CollapsibleDetail";
import {
  AddButton,
  DetailHero,
  DetailHeroSkeleton,
  StatusButton,
} from "../../components/detail/DetailHero";
import { PressableScale, usePop } from "../../components/motion";
import { InfoSections, InfoSkeleton, type InfoFact } from "../../components/show/ShowInfoTab";
import { ShowStatusSheet } from "../../components/show/ShowStatusSheet";
import { ErrorState, errorMessage, IconButton } from "../../components/ui";
import { haptic } from "../../lib/haptics";
import {
  useAddShow,
  useRemoveShow,
  useSetShowStatus,
  useShow,
  useToggleMovieWatched,
  useTmdbMovieDetail,
} from "../../lib/queries";
import { useHasTmdbKey } from "../../lib/store";
import { backdropUrl } from "../../lib/tmdb";
import type { Show, ShowStatus } from "../../lib/types";

export default function MovieDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const movieId = Number(id);
  const router = useRouter();
  const { t } = useTranslation();
  const hasKey = useHasTmdbKey();

  const { data: dbMovie, isLoading: dbLoading } = useShow(movieId, "movie");
  const inLibrary = !!dbMovie;

  const {
    data: detail,
    isLoading: detailLoading,
    isError,
    error,
    refetch,
  } = useTmdbMovieDetail(movieId, hasKey && Number.isFinite(movieId));

  const addShow = useAddShow();
  const removeShow = useRemoveShow();
  const setStatus = useSetShowStatus();
  const toggleWatched = useToggleMovieWatched();
  const [statusOpen, setStatusOpen] = useState(false);

  const movie: Show | null = useMemo(() => {
    if (dbMovie) return dbMovie;
    if (detail) {
      return {
        id: detail.id,
        media_type: "movie",
        title: detail.title,
        poster_path: detail.poster_path,
        overview: detail.overview,
        first_air_date: detail.release_date,
        status: "watching",
        added_at: 0,
        source: "manual",
        watched_at: null,
      };
    }
    return null;
  }, [dbMovie, detail]);

  function onAdd() {
    if (!movie) return;
    addShow.mutate(
      { show: { ...movie, media_type: "movie", watched_at: null } },
      { onError: (e) => Alert.alert("Couldn't add movie", errorMessage(e)) }
    );
  }

  function confirmRemove() {
    const doRemove = () =>
      removeShow.mutate(
        { id: movieId, mediaType: "movie" },
        {
          onSuccess: () => router.back(),
          onError: (e) =>
            Alert.alert("Couldn't remove movie", errorMessage(e)),
        }
      );
    if (typeof window !== "undefined" && window.confirm) {
      if (window.confirm("Remove this movie from your library?")) doRemove();
    } else {
      Alert.alert("Remove movie", "Remove this movie from your library?", [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: doRemove },
      ]);
    }
  }

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

  if (dbLoading || (!dbMovie && detailLoading)) {
    return (
      <View className="flex-1 bg-bg">
        <DetailHeroSkeletonLayout>
          <DetailHeroSkeleton withProgress={false} />
          <InfoSkeleton />
        </DetailHeroSkeletonLayout>
        <BackOverlay onBack={goBack} />
      </View>
    );
  }

  if (!dbMovie && (isError || !hasKey) && !detail) {
    return (
      <View className="flex-1 bg-bg">
        <ErrorState
          icon={hasKey ? "cloud-offline-outline" : "key-outline"}
          title="Couldn't load this movie"
          message={
            hasKey
              ? errorMessage(error)
              : "Add a TMDB API key in You → Settings to load movie details."
          }
          onRetry={hasKey ? () => refetch() : undefined}
        />
        <BackOverlay onBack={goBack} />
      </View>
    );
  }

  const year = movie?.first_air_date?.slice(0, 4);
  const runtime = detail?.runtime
    ? detail.runtime >= 60
      ? `${Math.floor(detail.runtime / 60)}h ${detail.runtime % 60}m`
      : `${detail.runtime}m`
    : null;
  const watched =
    inLibrary &&
    (dbMovie?.watched_at != null || dbMovie?.status === "completed");

  const facts: InfoFact[] = [
    detail && detail.vote_count > 0
      ? {
          icon: "star-outline" as const,
          label: "Rating",
          value: `${detail.vote_average.toFixed(1)} / 10`,
        }
      : null,
    movie?.first_air_date
      ? { icon: "calendar-outline" as const, label: "Released", value: movie.first_air_date }
      : null,
    runtime ? { icon: "time-outline" as const, label: "Runtime", value: runtime } : null,
    detail?.status
      ? { icon: "pulse-outline" as const, label: "Status", value: detail.status }
      : null,
  ].filter(Boolean) as InfoFact[];

  type Row = { type: "info" } | { type: "info-skeleton" };
  const rows: Row[] = [
    detailLoading && !detail ? { type: "info-skeleton" } : { type: "info" },
  ];

  const hero = (
    <DetailHero
      posterPath={movie?.poster_path ?? null}
      title={movie?.title ?? "Movie"}
      meta={[year, runtime, detail?.status]}
      rating={
        detail ? { average: detail.vote_average, count: detail.vote_count } : null
      }
      badge={inLibrary && dbMovie?.source === "tvtime" ? t("show.fromTvTime") : null}
    >
      <View className="flex-row gap-3 mt-4">
        {inLibrary && movie ? (
          <>
            <StatusButton status={movie.status} onPress={() => setStatusOpen(true)} />
            <WatchedToggle
              watched={!!watched}
              pending={toggleWatched.isPending}
              onPress={() =>
                toggleWatched.mutate({ id: movieId, watched: !watched })
              }
            />
          </>
        ) : (
          <AddButton
            label={addShow.isPending ? t("show.adding") : t("show.addToLibrary")}
            pending={addShow.isPending}
            disabled={!movie}
            onPress={onAdd}
          />
        )}
      </View>
    </DetailHero>
  );

  return (
    <View className="flex-1 bg-bg">
      <CollapsibleDetail<Row>
        title={movie?.title ?? ""}
        backdrop={backdropUrl(detail?.backdrop_path ?? null)}
        hero={hero}
        data={rows}
        keyExtractor={(r) => r.type}
        topBarRight={
          inLibrary ? (
            <IconButton
              icon="ellipsis-horizontal"
              label={t("show.status")}
              onPress={() => setStatusOpen(true)}
            />
          ) : null
        }
        renderItem={({ item }) =>
          item.type === "info-skeleton" ? (
            <InfoSkeleton />
          ) : (
            <InfoSections
              overview={movie?.overview}
              genres={detail?.genres}
              facts={facts}
              cast={detail?.credits?.cast}
            />
          )
        }
      />

      {inLibrary && movie ? (
        <ShowStatusSheet
          visible={statusOpen}
          current={movie.status}
          onClose={() => setStatusOpen(false)}
          onSelect={(s: ShowStatus) =>
            setStatus.mutate({
              id: movieId,
              status: s,
              mediaType: "movie",
            })
          }
          onRemove={confirmRemove}
        />
      ) : null}
    </View>
  );
}

function WatchedToggle({
  watched,
  pending,
  onPress,
}: {
  watched: boolean;
  pending: boolean;
  onPress: () => void;
}) {
  const pop = usePop(watched);
  return (
    <PressableScale
      onPress={() => {
        if (pending) return;
        haptic(watched ? "light" : "success");
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: watched }}
      className={`h-12 px-4 rounded-2xl flex-row items-center justify-center border ${
        watched ? "bg-success/15 border-success/30" : "bg-surface border-white/10"
      }`}
    >
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Ionicons
          name={watched ? "checkmark-circle" : "ellipse-outline"}
          size={22}
          color={watched ? "#3ecf8e" : "#9a9ab0"}
        />
      </Animated.View>
      <Text className={`ml-2 font-bold ${watched ? "text-success" : "text-text"}`}>
        {watched ? "Watched" : "Mark watched"}
      </Text>
    </PressableScale>
  );
}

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
