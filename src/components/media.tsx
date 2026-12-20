"use client";

import { Check, CheckCheck, Film, Loader2, Tv } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { haptic } from "@/lib/haptics";
import { posterUrl, stillUrl } from "@/lib/tmdb";
import type { Episode, Show, ShowStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

/** An image that fades in over a shimmer once it has loaded, so nothing jumps. */
export function FadeImg({
  src,
  alt = "",
  className,
  imgClassName,
  children,
  eager = false,
}: {
  src: string;
  alt?: string;
  className?: string;
  imgClassName?: string;
  children?: ReactNode;
  eager?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={cn("relative overflow-hidden", !loaded && "ep-shimmer", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        data-loaded={loaded}
        ref={(el) => {
          // Cached images can finish before React attaches onLoad.
          if (el?.complete && el.naturalWidth > 0 && !loaded) setLoaded(true);
        }}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={cn("ep-img absolute inset-0 size-full object-cover", imgClassName)}
      />
      {children}
    </div>
  );
}

export function Poster({
  path,
  size = "w342",
  title,
  className,
  eager,
}: {
  path: string | null;
  size?: "w185" | "w342" | "w500";
  title?: string;
  className?: string;
  eager?: boolean;
}) {
  const url = posterUrl(path, size);
  if (url) return <FadeImg src={url} alt={title ?? ""} className={className} eager={eager} />;
  return (
    <div className={cn("flex flex-col items-center justify-center bg-secondary px-1 text-center", className)}>
      <Film className="size-5 text-muted-foreground/70" />
      {title && <span className="mt-1 line-clamp-2 text-[10px] text-muted-foreground">{title}</span>}
    </div>
  );
}

/** Landscape episode still (16:9), with a TV icon when missing. */
export function EpisodeStill({ path, className, children }: { path: string | null; className?: string; children?: ReactNode }) {
  const url = stillUrl(path, "w300");
  if (url) return <FadeImg src={url} className={className}>{children}</FadeImg>;
  return (
    <div className={cn("relative grid place-items-center bg-secondary", className)}>
      <Tv className="size-4 text-muted-foreground/70" />
      {children}
    </div>
  );
}

const STATUS_STYLES: Record<ShowStatus, string> = {
  watching: "bg-primary/20 text-primary",
  plan: "bg-warning/20 text-warning",
  paused: "bg-[#5b8def]/20 text-[#5b8def]",
  completed: "bg-success/20 text-success",
  dropped: "bg-muted-foreground/20 text-muted-foreground",
};

export function StatusPill({ status }: { status: ShowStatus }) {
  const { t } = useTranslation();
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS_STYLES[status])}>
      {t(`status.${status}`)}
    </span>
  );
}

/** Rounded progress track with a gradient fill that grows smoothly. */
export function ProgressBar({ value, total, className }: { value: number; total: number; className?: string }) {
  const pct = total > 0 ? Math.min(1, value / total) : 0;
  const done = total > 0 && value >= total;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-white/10", className)}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500 ease-out",
          done ? "bg-gradient-to-r from-[#3ecf8e] to-[#2bb57a]" : "bg-gradient-to-r from-[#9b7bff] to-[#7c5cff]",
        )}
        style={{ width: `${pct * 100}%` }}
      />
    </div>
  );
}

/** Zero-padded "S05 · E04" episode label. */
export function episodeLabel(season: number, number: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `S${pad(season)} · E${pad(number)}`;
}

/** Round "mark watched" check with a pop when it turns on. */
export function WatchCheck({
  checked = false,
  pending = false,
  onToggle,
  size = 30,
  label,
  className,
}: {
  checked?: boolean;
  pending?: boolean;
  onToggle?: () => void;
  size?: number;
  label?: string;
  className?: string;
}) {
  const mark = pending ? (
    <Loader2 className="animate-spin text-primary" style={{ width: size * 0.7, height: size * 0.7 }} />
  ) : (
    <span
      key={checked ? "on" : "off"}
      className={cn(
        "grid place-items-center rounded-full transition-colors",
        checked ? "ep-pop bg-success text-background" : "border-2 border-white/30",
      )}
      style={{ width: size, height: size }}
    >
      {checked && <Check strokeWidth={3} style={{ width: size * 0.58, height: size * 0.58 }} />}
    </span>
  );
  if (!onToggle) {
    return (
      <span className={cn("grid place-items-center", className)} style={{ width: size, height: size }}>
        {mark}
      </span>
    );
  }
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-busy={pending}
      aria-label={label}
      disabled={pending}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (pending) return;
        haptic(checked ? "light" : "success");
        onToggle();
      }}
      className={cn(
        "relative grid shrink-0 place-items-center transition-transform active:scale-90 before:absolute before:-inset-2.5",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {mark}
    </button>
  );
}

/**
 * A rich library/continue-watching row: poster, title, an inset "next episode" chip and a
 * progress bar. `next` is null when the show is caught up.
 */
export function EpisodeProgressCard({
  show,
  next,
  watchedCount,
  totalCount,
  onOpen,
  onMarkWatched,
  marking = false,
}: {
  show: Show;
  next: Episode | null;
  watchedCount: number;
  totalCount: number;
  onOpen: () => void;
  onMarkWatched?: () => void;
  marking?: boolean;
}) {
  const { t } = useTranslation();
  const caughtUpLabel =
    show.status === "completed"
      ? t("card.completed")
      : totalCount > 0 && watchedCount >= totalCount
        ? t("card.caughtUp")
        : show.media_type === "movie"
          ? watchedCount > 0
            ? t("card.watched")
            : t("card.notWatched")
          : t("card.nothingYet");
  const remaining = Math.max(0, totalCount - watchedCount);

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      aria-label={show.title}
      className="flex cursor-pointer overflow-hidden rounded-3xl border border-white/5 bg-card transition-transform duration-150 select-none active:scale-[0.98]"
    >
      <Poster path={show.poster_path} size="w185" title={show.title} className="min-h-[136px] w-[88px] shrink-0 self-stretch" />
      <div className="flex min-w-0 flex-1 flex-col justify-between p-3">
        <div className="flex items-center gap-2">
          <p className="flex-1 truncate text-[15px] font-bold" dir="auto">
            {show.title}
          </p>
          {next && remaining > 1 && (
            <span className="shrink-0 text-[11px] text-muted-foreground">{t("card.left", { count: remaining })}</span>
          )}
        </div>

        {next ? (
          <div className="mt-2 flex items-center overflow-hidden rounded-2xl bg-secondary">
            <EpisodeStill path={next.still_path} className="h-[60px] w-24 shrink-0" />
            <div className="min-w-0 flex-1 px-3 py-2">
              <p className="text-xs font-bold tracking-wide text-primary" dir="ltr">
                {episodeLabel(next.season, next.number)}
              </p>
              <p className="mt-0.5 truncate text-xs" dir="auto">
                {next.title ?? t("card.episodeN", { n: next.number })}
              </p>
            </div>
            {onMarkWatched && (
              <WatchCheck
                className="me-3"
                pending={marking}
                label={t("card.markWatched", { label: episodeLabel(next.season, next.number) })}
                onToggle={onMarkWatched}
              />
            )}
          </div>
        ) : (
          <div className="mt-2 flex h-11 items-center gap-2 rounded-2xl bg-success/10 px-3 text-xs font-semibold text-success">
            <CheckCheck className="size-4" /> {caughtUpLabel}
          </div>
        )}

        <div className="mt-2.5 flex items-center gap-2">
          <ProgressBar value={watchedCount} total={totalCount} />
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {watchedCount}/{totalCount}
          </span>
        </div>
      </div>
    </div>
  );
}
