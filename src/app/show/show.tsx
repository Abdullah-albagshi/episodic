"use client";

import { Activity, CalendarDays, CloudOff, KeyRound, Layers, MoreHorizontal, Star, Tv } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ask, confirmAction } from "@/components/ConfirmDialog";
import { CollapsibleDetail, DetailSkeleton, useGoBack } from "@/components/detail/CollapsibleDetail";
import { AddButton, DetailHero, StatusButton, StatusSheet, WatchProgress } from "@/components/detail/DetailHero";
import { InfoSections, InfoSkeleton, type InfoFact } from "@/components/detail/InfoSections";
import { EpisodeRow, SeasonHeader, type EpisodeSection } from "@/components/show/Episodes";
import { BackButton } from "@/components/detail/CollapsibleDetail";
import { EmptyState, EpisodeRowSkeleton, ErrorState } from "@/components/States";
import { isEpisodeReleased, skippedPriorInSeason, unreleasedInSeason } from "@/lib/episodes";
import {
  useAddShow,
  useEpisodes,
  useMarkEpisodesWatched,
  useRemoveShow,
  useRestoreShow,
  useSetShowStatus,
  useShow,
  useTmdbEpisodes,
  useTmdbShowDetail,
  useToggleEpisode,
  useToggleSeason,
} from "@/lib/queries";
import { useAppStore, useHasTmdbKey } from "@/lib/store";
import { backdropUrl, type TmdbShowDetail } from "@/lib/tmdb";
import { toast } from "@/lib/toast";
import type { Episode, Show, ShowStatus } from "@/lib/types";

type Tab = "info" | "episodes";

function ShowInfo({ detail }: { detail: TmdbShowDetail | null | undefined }) {
  const { t } = useTranslation();
  if (!detail) return <p className="px-8 py-10 text-center text-muted-foreground">{t("show.detailsUnavailable")}</p>;
  const episodeCount = (detail.seasons ?? []).filter((s) => s.season_number > 0).reduce((n, s) => n + (s.episode_count ?? 0), 0);
  const facts = [
    detail.vote_count > 0 ? { icon: Star, label: t("show.rating"), value: `${detail.vote_average.toFixed(1)} / 10` } : null,
    detail.first_air_date ? { icon: CalendarDays, label: t("show.firstAired"), value: detail.first_air_date } : null,
    detail.status ? { icon: Activity, label: t("show.status"), value: detail.status } : null,
    detail.number_of_seasons
      ? {
          icon: Layers,
          label: t("show.seasons"),
          value: episodeCount ? t("show.seasonsValue", { seasons: detail.number_of_seasons, episodes: episodeCount }) : String(detail.number_of_seasons),
        }
      : null,
  ].filter(Boolean) as InfoFact[];
  return (
    <InfoSections
      overview={detail.overview}
      genres={detail.genres}
      facts={facts}
      cast={detail.credits?.cast}
      reviews={detail.reviews?.results}
      reviewCount={detail.reviews?.results?.length}
    />
  );
}

/** Keyed by id so a different show starts fresh (tab, sheets, collapsed seasons) even though the page stays mounted. */
export default function ShowScreen() {
  const showId = Number(useSearchParams().get("id"));
  return <ShowDetail key={showId} showId={showId} />;
}

function ShowDetail({ showId }: { showId: number }) {
  const { t } = useTranslation();
  const goBack = useGoBack();
  const hasKey = useHasTmdbKey();
  const skipEpisodePrompt = useAppStore((s) => s.skipEpisodePrompt);
  const setSkipEpisodePrompt = useAppStore((s) => s.setSkipEpisodePrompt);
  const validId = Number.isFinite(showId) && showId > 0;

  const { data: dbShow, isLoading: showLoading } = useShow(showId);
  const inLibrary = !!dbShow;
  const wantPreviewEps = !showLoading && !dbShow;

  const { data: dbEpisodes, isLoading: dbEpisodesLoading, isError: dbEpisodesError, error: dbEpisodesErr, refetch: refetchDbEpisodes } =
    useEpisodes(showId, inLibrary);
  const { data: tmdbDetail, isLoading: detailLoading, isError: detailError, error: detailErr, refetch: refetchDetail } = useTmdbShowDetail(
    showId,
    validId && hasKey,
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
  const restoreShow = useRestoreShow();
  const addShow = useAddShow();

  const [tab, setTab] = useState<Tab>("episodes");
  const [statusOpen, setStatusOpen] = useState(false);
  const [collapseOverrides, setCollapseOverrides] = useState<Record<number, boolean>>({});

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

  const episodes = useMemo(() => (inLibrary ? (dbEpisodes ?? []) : (previewEpisodes ?? [])), [inLibrary, dbEpisodes, previewEpisodes]);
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
      .sort((a, b) => (a[0] === 0 ? 1 : b[0] === 0 ? -1 : a[0] - b[0]))
      .map(([season, data]) => {
        const watched = data.filter((e) => e.watched_at != null).length;
        const fullyWatched = data.length > 0 && watched === data.length;
        const collapsed = collapseOverrides[season] ?? fullyWatched;
        return { season, total: data.length, watched, collapsed, data: collapsed ? [] : data };
      });
  }, [episodes, collapseOverrides]);

  const mainEpisodes = episodes.filter((e) => e.season > 0);
  const totalWatched = mainEpisodes.filter((e) => e.watched_at != null).length;
  const totalMain = mainEpisodes.length;

  async function onToggleEpisode(e: Episode) {
    if (!inLibrary) return;
    if (e.watched_at != null) {
      toggleEpisode.mutate({ showId: e.show_id, season: e.season, number: e.number, watched: false });
      return;
    }
    if (!isEpisodeReleased(e)) {
      const ok = await confirmAction({
        title: t("show.notReleasedTitle"),
        message: t("show.notReleasedBody"),
        confirmLabel: t("show.markWatched"),
        cancelLabel: t("common.cancel"),
      });
      if (!ok) return;
    }
    const skipped = skippedPriorInSeason(episodes, e);
    let toMark = [{ season: e.season, number: e.number }];
    if (skipped.length > 0) {
      const withSkipped = [...skipped.map((s) => ({ season: s.season, number: s.number })), ...toMark];
      if (skipEpisodePrompt === "never") {
        toMark = withSkipped;
      } else {
        const choice = await ask({
          title: t("show.skipTitle"),
          message: t("show.skipBody", { count: skipped.length }),
          confirmLabel: t("show.skipYes"),
          cancelLabel: t("common.cancel"),
          extra: [
            { label: t("show.skipOnlyThis"), value: "no" },
            { label: t("show.skipNever"), value: "never" },
          ],
        });
        if (choice == null) return;
        if (choice === "confirm" || choice === "never") {
          toMark = withSkipped;
          if (choice === "never") void setSkipEpisodePrompt("never");
        }
      }
    }
    if (toMark.length === 1) {
      toggleEpisode.mutate({ showId: e.show_id, season: e.season, number: e.number, watched: true });
    } else {
      markEpisodes.mutate(
        { showId: e.show_id, episodes: toMark },
        { onSuccess: () => toast.success(t("toast.markedMany", { count: toMark.length })) },
      );
    }
  }

  async function onToggleSeason(section: EpisodeSection) {
    if (!inLibrary) return;
    const allWatched = section.watched === section.total;
    if (!allWatched) {
      const unreleased = unreleasedInSeason(episodes, section.season);
      if (unreleased.length > 0) {
        const ok = await confirmAction({
          title: t("show.someUnreleasedTitle"),
          message: t("show.someUnreleasedBody", { count: unreleased.length }),
          confirmLabel: t("show.markAll"),
          cancelLabel: t("common.cancel"),
        });
        if (!ok) return;
      }
    }
    // Remember which episodes were already watched, so Undo puts the season back exactly.
    const before = episodes.filter((e) => e.season === section.season);
    toggleSeason.mutate(
      { showId, season: section.season, watched: !allWatched },
      {
        onSuccess: () => {
          if (allWatched) return;
          const label = section.season === 0 ? t("show.specials") : t("show.season", { n: section.season });
          toast.undo(t("toast.seasonMarked", { season: label }), () => {
            toggleSeason.mutate(
              { showId, season: section.season, watched: false },
              {
                onSuccess: () => {
                  const prev = before.filter((e) => e.watched_at != null).map((e) => ({ season: e.season, number: e.number }));
                  if (prev.length) markEpisodes.mutate({ showId, episodes: prev });
                },
              },
            );
          });
        },
      },
    );
  }

  function onAdd() {
    if (!show) return;
    addShow.mutate(
      { show, episodes: previewEpisodes },
      {
        onSuccess: () => toast.success(t("toast.added", { title: show.title })),
        onError: (e) => toast.error(t("toast.addFailed"), e),
      },
    );
  }

  async function onRemove() {
    const ok = await confirmAction({
      title: t("show.remove"),
      message: t("show.removeConfirm"),
      confirmLabel: t("show.removeAction"),
      cancelLabel: t("common.cancel"),
      destructive: true,
    });
    if (!ok) return;
    removeShow.mutate(
      { id: showId, mediaType: "tv" },
      {
        onSuccess: ({ show: removed, episodes: eps }) => {
          goBack();
          if (removed) {
            toast.undo(t("toast.removed", { title: removed.title }), () => restoreShow.mutate({ show: removed, episodes: eps }), t("toast.removedHint"));
          }
        },
        onError: (e) => toast.error(t("toast.removeFailed"), e),
      },
    );
  }

  const sectionsRef = useRef(sections);
  // Rows are memoized; they call through a ref so they always reach the latest handlers.
  const handlers = useRef({ onToggleEpisode, onToggleSeason });
  useLayoutEffect(() => {
    handlers.current = { onToggleEpisode, onToggleSeason };
    sectionsRef.current = sections;
  });
  const toggleEp = useCallback((e: Episode) => void handlers.current.onToggleEpisode(e), []);
  const toggleSeasonCb = useCallback((s: EpisodeSection) => void handlers.current.onToggleSeason(s), []);
  const toggleCollapse = useCallback(
    (season: number) =>
      setCollapseOverrides((prev) => {
        const current = sectionsRef.current.find((s) => s.season === season)?.collapsed ?? false;
        return { ...prev, [season]: !current };
      }),
    [],
  );

  const isEpisodePending = (e: Episode) =>
    (toggleEpisode.isPending &&
      toggleEpisode.variables?.showId === e.show_id &&
      toggleEpisode.variables?.season === e.season &&
      toggleEpisode.variables?.number === e.number) ||
    (markEpisodes.isPending &&
      markEpisodes.variables?.showId === e.show_id &&
      !!markEpisodes.variables?.episodes.some((x) => x.season === e.season && x.number === e.number));

  const tabs = useMemo(
    () => [
      { key: "info" as const, label: t("show.info") },
      { key: "episodes" as const, label: t("show.episodes") },
    ],
    [t],
  );

  if (validId && (showLoading || (!dbShow && detailLoading))) {
    return <DetailSkeleton withProgress={false} onBack={goBack} />;
  }

  if (!validId || (!dbShow && (detailError || !hasKey) && !tmdbDetail)) {
    return (
      <div className="pt-safe min-h-dvh">
        <div className="px-3 py-1.5">
          <BackButton onClick={goBack} />
        </div>
        <ErrorState
          icon={hasKey ? CloudOff : KeyRound}
          title={t("show.loadFailed")}
          error={hasKey ? detailErr : t("show.needKey")}
          onRetry={hasKey && validId ? () => refetchDetail() : undefined}
        />
      </div>
    );
  }

  const year = show?.first_air_date?.slice(0, 4);
  const seasons = tmdbDetail?.number_of_seasons;

  return (
    <>
      <CollapsibleDetail
        title={show?.title ?? ""}
        backdrop={backdropUrl(tmdbDetail?.backdrop_path ?? null)}
        tabs={tabs}
        tab={tab}
        onTabChange={setTab}
        topBarRight={
          inLibrary ? (
            <button
              type="button"
              aria-label={t("show.status")}
              onClick={() => setStatusOpen(true)}
              className="grid size-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur-sm active:scale-90"
            >
              <MoreHorizontal className="size-5" />
            </button>
          ) : null
        }
        hero={
          <DetailHero
            posterPath={show?.poster_path ?? null}
            title={show?.title ?? ""}
            meta={[year, seasons ? t("show.seasonCount", { count: seasons }) : null, tmdbDetail?.status]}
            rating={tmdbDetail ? { average: tmdbDetail.vote_average, count: tmdbDetail.vote_count } : null}
            badge={inLibrary && show?.source === "tvtime" ? t("show.fromTvTime") : null}
          >
            {inLibrary && totalMain > 0 && <WatchProgress watched={totalWatched} total={totalMain} />}
            <div className="mt-3 flex">
              {inLibrary && show ? (
                <StatusButton status={show.status} onClick={() => setStatusOpen(true)} />
              ) : (
                <AddButton label={addShow.isPending ? t("show.adding") : t("show.addToLibrary")} pending={addShow.isPending} disabled={!show} onClick={onAdd} />
              )}
            </div>
          </DetailHero>
        }
      >
        {tab === "info" ? (
          detailLoading && !tmdbDetail ? (
            <InfoSkeleton />
          ) : (
            <ShowInfo detail={tmdbDetail} />
          )
        ) : episodes.length === 0 ? (
          episodesLoading ? (
            <div className="pt-2">
              {Array.from({ length: 8 }, (_, i) => (
                <EpisodeRowSkeleton key={i} />
              ))}
            </div>
          ) : episodesError ? (
            <ErrorState compact title={t("show.episodesFailed")} error={episodesErr} onRetry={() => refetchEpisodes()} />
          ) : (
            <EmptyState compact icon={Tv} title={t("show.noEpisodes")} subtitle={hasKey || inLibrary ? t("show.noEpisodesHint") : t("show.needKey")} />
          )
        ) : (
          <div>
            {sections.map((section) => (
              <section key={section.season}>
                <SeasonHeader
                  section={section}
                  inLibrary={inLibrary}
                  pending={toggleSeason.isPending && toggleSeason.variables?.showId === showId && toggleSeason.variables?.season === section.season}
                  onToggleCollapse={toggleCollapse}
                  onToggleSeason={toggleSeasonCb}
                />
                {section.data.map((e) => (
                  <EpisodeRow key={`${e.season}:${e.number}`} episode={e} inLibrary={inLibrary} pending={isEpisodePending(e)} onToggle={toggleEp} />
                ))}
              </section>
            ))}
          </div>
        )}
      </CollapsibleDetail>

      {inLibrary && show && (
        <StatusSheet
          open={statusOpen}
          onOpenChange={setStatusOpen}
          current={show.status}
          onSelect={(s: ShowStatus) => setStatus.mutate({ id: showId, status: s })}
          onRemove={onRemove}
        />
      )}
    </>
  );
}
