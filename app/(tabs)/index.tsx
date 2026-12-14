import { useRouter } from "expo-router";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { SectionList } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WelcomeSignIn } from "../../components/account/WelcomeSignIn";
import { FadeIn } from "../../components/motion";
import {
  Button,
  EmptyState,
  EpisodeProgressCard,
  ErrorState,
  errorMessage,
  ProgressCardSkeleton,
  ScreenTitle,
  SectionHeader,
  SkeletonList,
} from "../../components/ui";
import { useContinueWatching, useToggleEpisode } from "../../lib/queries";
import type { ContinueItem } from "../../lib/types";

const STALE_AFTER_MS = 30 * 24 * 60 * 60 * 1000; // ~1 month

export default function HomeScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const {
    data: items,
    isLoading,
    isError,
    error,
    refetch,
  } = useContinueWatching();
  const toggleEpisode = useToggleEpisode();

  const sections = useMemo(() => {
    if (!items) return [];
    const cutoff = Date.now() - STALE_AFTER_MS;
    const current: ContinueItem[] = [];
    const stale: ContinueItem[] = [];
    for (const item of items) {
      const isStale = item.watchedCount === 0 || item.lastActivityAt < cutoff;
      (isStale ? stale : current).push(item);
    }
    current.sort((a, b) => b.lastActivityAt - a.lastActivityAt);
    stale.sort((a, b) => b.lastActivityAt - a.lastActivityAt);
    const result: { title: string; data: ContinueItem[] }[] = [];
    if (current.length > 0) {
      result.push({ title: t("home.currentlyWatching"), data: current });
    }
    if (stale.length > 0) {
      result.push({ title: t("home.stale"), data: stale });
    }
    return result;
  }, [items, t]);

  function markWatched(item: ContinueItem) {
    toggleEpisode.mutate({
      showId: item.show.id,
      season: item.next.season,
      number: item.next.number,
      watched: true,
    });
  }

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={["top"]}>
      <ScreenTitle title={t("home.title")} subtitle={t("home.subtitle")} />
      <WelcomeSignIn />
      {isLoading ? (
        <SkeletonList count={4} render={() => <ProgressCardSkeleton />} />
      ) : isError ? (
        <ErrorState
          title={t("home.errorTitle")}
          message={errorMessage(error)}
          onRetry={() => refetch()}
          retryLabel={t("common.tryAgain")}
        />
      ) : sections.length === 0 ? (
        <EmptyState
          icon="play-circle-outline"
          title={t("home.emptyTitle")}
          subtitle={t("home.emptySubtitle")}
          action={
            <Button
              label={t("tabs.search")}
              icon="search"
              onPress={() => router.push("/search")}
            />
          }
        />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(i) => String(i.show.id)}
          contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 12 }}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          renderSectionHeader={({ section }) => (
            <SectionHeader title={section.title} count={section.data.length} />
          )}
          renderItem={({ item, index }) => (
            <FadeIn index={index}>
            <EpisodeProgressCard
              show={item.show}
              next={item.next}
              watchedCount={item.watchedCount}
              totalCount={item.totalCount}
              onPress={() => router.push(`/show/${item.show.id}`)}
              onMarkWatched={() => markWatched(item)}
              marking={
                toggleEpisode.isPending &&
                toggleEpisode.variables?.showId === item.show.id
              }
            />
            </FadeIn>
          )}
        />
      )}
    </SafeAreaView>
  );
}
