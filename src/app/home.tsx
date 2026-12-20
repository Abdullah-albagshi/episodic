"use client";

import { PlayCircle, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { WelcomeSignIn } from "@/components/account/WelcomeSignIn";
import { EpisodeProgressCard, episodeLabel } from "@/components/media";
import { ScreenTitle, SectionHeader } from "@/components/PageHeader";
import { EmptyState, ErrorState, ProgressCardSkeleton, SkeletonList } from "@/components/States";
import { Button } from "@/components/ui/button";
import { useContinueWatching, useToggleEpisode } from "@/lib/queries";
import { toast } from "@/lib/toast";
import type { ContinueItem } from "@/lib/types";

const STALE_AFTER_MS = 30 * 24 * 60 * 60 * 1000; // ~1 month

export default function HomeScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: items, isLoading, isError, error, refetch } = useContinueWatching();
  const toggleEpisode = useToggleEpisode();
  const [openedAt] = useState(() => Date.now());

  const sections = useMemo(() => {
    if (!items) return [];
    const cutoff = openedAt - STALE_AFTER_MS;
    const current: ContinueItem[] = [];
    const stale: ContinueItem[] = [];
    for (const item of items) {
      const isStale = item.watchedCount === 0 || item.lastActivityAt < cutoff;
      (isStale ? stale : current).push(item);
    }
    current.sort((a, b) => b.lastActivityAt - a.lastActivityAt);
    stale.sort((a, b) => b.lastActivityAt - a.lastActivityAt);
    const result: { title: string; data: ContinueItem[] }[] = [];
    if (current.length) result.push({ title: t("home.currentlyWatching"), data: current });
    if (stale.length) result.push({ title: t("home.stale"), data: stale });
    return result;
  }, [items, t, openedAt]);

  function markWatched(item: ContinueItem) {
    const target = { showId: item.show.id, season: item.next.season, number: item.next.number };
    toggleEpisode.mutate(
      { ...target, watched: true },
      {
        onSuccess: () =>
          toast.undo(t("toast.marked", { episode: episodeLabel(target.season, target.number) }), () =>
            toggleEpisode.mutate({ ...target, watched: false }),
          item.show.title),
        onError: (e) => toast.error(t("toast.saveFailed"), e),
      },
    );
  }

  return (
    <div>
      <ScreenTitle title={t("home.title")} subtitle={t("home.subtitle")} />
      <WelcomeSignIn />
      <div className="px-4">
        {isLoading ? (
          <SkeletonList count={4} render={() => <ProgressCardSkeleton />} />
        ) : isError ? (
          <ErrorState title={t("home.errorTitle")} error={error} onRetry={() => refetch()} />
        ) : sections.length === 0 ? (
          <EmptyState
            icon={PlayCircle}
            title={t("home.emptyTitle")}
            subtitle={t("home.emptySubtitle")}
            action={
              <Button asChild className="h-12 w-full rounded-xl">
                <Link href="/search">
                  <Search /> {t("tabs.search")}
                </Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 pb-4">
            {sections.map((section) => (
              <section key={section.title} className="grid gap-3">
                <SectionHeader title={section.title} count={section.data.length} />
                {section.data.map((item, i) => (
                  <div key={item.show.id} className="ep-fade-in" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
                    <EpisodeProgressCard
                      show={item.show}
                      next={item.next}
                      watchedCount={item.watchedCount}
                      totalCount={item.totalCount}
                      onOpen={() => router.push(`/show?id=${item.show.id}`)}
                      onMarkWatched={() => markWatched(item)}
                      marking={toggleEpisode.isPending && toggleEpisode.variables?.showId === item.show.id}
                    />
                  </div>
                ))}
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
