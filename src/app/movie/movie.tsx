"use client";

import { Activity, CalendarDays, CheckCircle2, Circle, Clock, CloudOff, KeyRound, MoreHorizontal, Star } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { confirmAction } from "@/components/ConfirmDialog";
import { BackButton, CollapsibleDetail, DetailSkeleton, useGoBack } from "@/components/detail/CollapsibleDetail";
import { AddButton, DetailHero, StatusButton, StatusSheet } from "@/components/detail/DetailHero";
import { InfoSections, InfoSkeleton, type InfoFact } from "@/components/detail/InfoSections";
import { ErrorState } from "@/components/States";
import { haptic } from "@/lib/haptics";
import { useAddShow, useRemoveShow, useRestoreShow, useSetShowStatus, useShow, useTmdbMovieDetail, useToggleMovieWatched } from "@/lib/queries";
import { useHasTmdbKey } from "@/lib/store";
import { backdropUrl } from "@/lib/tmdb";
import { toast } from "@/lib/toast";
import type { Show, ShowStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

function WatchedToggle({ watched, pending, onToggle }: { watched: boolean; pending: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={watched}
      disabled={pending}
      onClick={() => {
        haptic(watched ? "light" : "success");
        onToggle();
      }}
      className={cn(
        "flex h-12 items-center justify-center gap-2 rounded-2xl border px-4 font-bold transition-transform active:scale-[0.97]",
        watched ? "border-success/30 bg-success/15 text-success" : "border-foreground/10 bg-card",
      )}
    >
      {watched ? <CheckCircle2 key="on" className="ep-pop size-[22px]" /> : <Circle className="size-[22px] text-muted-foreground" />}
      {watched ? t("movie.watched") : t("movie.markWatched")}
    </button>
  );
}

/** Keyed by id so a different movie starts fresh (tab, sheets, collapsed seasons) even though the page stays mounted. */
export default function MovieScreen() {
  const movieId = Number(useSearchParams().get("id"));
  return <MovieDetail key={movieId} movieId={movieId} />;
}

function MovieDetail({ movieId }: { movieId: number }) {
  const { t } = useTranslation();
  const goBack = useGoBack();
  const hasKey = useHasTmdbKey();
  const validId = Number.isFinite(movieId) && movieId > 0;

  const { data: dbMovie, isLoading: dbLoading } = useShow(movieId, "movie");
  const inLibrary = !!dbMovie;
  const { data: detail, isLoading: detailLoading, isError, error, refetch } = useTmdbMovieDetail(movieId, hasKey && validId);

  const addShow = useAddShow();
  const removeShow = useRemoveShow();
  const restoreShow = useRestoreShow();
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
      {
        onSuccess: () => toast.success(t("toast.added", { title: movie.title })),
        onError: (e) => toast.error(t("toast.addFailed"), e),
      },
    );
  }

  async function onRemove() {
    const ok = await confirmAction({
      title: t("movie.remove"),
      message: t("movie.removeConfirm"),
      confirmLabel: t("show.removeAction"),
      cancelLabel: t("common.cancel"),
      destructive: true,
    });
    if (!ok) return;
    removeShow.mutate(
      { id: movieId, mediaType: "movie" },
      {
        onSuccess: ({ show: removed, episodes }) => {
          goBack();
          if (removed) toast.undo(t("toast.removed", { title: removed.title }), () => restoreShow.mutate({ show: removed, episodes }));
        },
        onError: (e) => toast.error(t("toast.removeFailed"), e),
      },
    );
  }

  if (validId && (dbLoading || (!dbMovie && detailLoading))) return <DetailSkeleton withProgress={false} onBack={goBack} />;

  if (!validId || (!dbMovie && (isError || !hasKey) && !detail)) {
    return (
      <div className="pt-safe min-h-dvh">
        <div className="px-3 py-1.5">
          <BackButton onClick={goBack} />
        </div>
        <ErrorState
          icon={hasKey ? CloudOff : KeyRound}
          title={t("movie.loadFailed")}
          error={hasKey ? error : t("movie.needKey")}
          onRetry={hasKey && validId ? () => refetch() : undefined}
        />
      </div>
    );
  }

  const year = movie?.first_air_date?.slice(0, 4);
  const runtime = detail?.runtime
    ? detail.runtime >= 60
      ? `${Math.floor(detail.runtime / 60)}h ${detail.runtime % 60}m`
      : `${detail.runtime}m`
    : null;
  const watched = inLibrary && (dbMovie?.watched_at != null || dbMovie?.status === "completed");
  const facts = [
    detail && detail.vote_count > 0 ? { icon: Star, label: t("show.rating"), value: `${detail.vote_average.toFixed(1)} / 10` } : null,
    movie?.first_air_date ? { icon: CalendarDays, label: t("movie.released"), value: movie.first_air_date } : null,
    runtime ? { icon: Clock, label: t("movie.runtime"), value: runtime } : null,
    detail?.status ? { icon: Activity, label: t("show.status"), value: detail.status } : null,
  ].filter(Boolean) as InfoFact[];

  return (
    <>
      <CollapsibleDetail
        title={movie?.title ?? ""}
        backdrop={backdropUrl(detail?.backdrop_path ?? null)}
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
            posterPath={movie?.poster_path ?? null}
            title={movie?.title ?? ""}
            meta={[year, runtime, detail?.status]}
            rating={detail ? { average: detail.vote_average, count: detail.vote_count } : null}
            badge={inLibrary && dbMovie?.source === "tvtime" ? t("show.fromTvTime") : null}
          >
            <div className="mt-4 flex gap-3">
              {inLibrary && movie ? (
                <>
                  <StatusButton status={movie.status} onClick={() => setStatusOpen(true)} />
                  <WatchedToggle
                    watched={!!watched}
                    pending={toggleWatched.isPending}
                    onToggle={() => toggleWatched.mutate({ id: movieId, watched: !watched })}
                  />
                </>
              ) : (
                <AddButton label={addShow.isPending ? t("show.adding") : t("show.addToLibrary")} pending={addShow.isPending} disabled={!movie} onClick={onAdd} />
              )}
            </div>
          </DetailHero>
        }
      >
        {detailLoading && !detail ? (
          <InfoSkeleton />
        ) : (
          <InfoSections overview={movie?.overview} genres={detail?.genres} facts={facts} cast={detail?.credits?.cast} />
        )}
      </CollapsibleDetail>
      {inLibrary && movie && (
        <StatusSheet
          open={statusOpen}
          onOpenChange={setStatusOpen}
          current={movie.status}
          onSelect={(s: ShowStatus) => setStatus.mutate({ id: movieId, status: s, mediaType: "movie" })}
          onRemove={onRemove}
        />
      )}
    </>
  );
}
