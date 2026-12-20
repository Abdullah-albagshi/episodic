"use client";

import { Bookmark, Check, CheckCheck, ChevronDown, Loader2, Pause, Play, Plus, Star, Trash2, XCircle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Poster, ProgressBar } from "@/components/media";
import { Sheet } from "@/components/Sheet";
import { haptic } from "@/lib/haptics";
import { SHOW_STATUSES, type ShowStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export const STATUS_ICONS: Record<ShowStatus, LucideIcon> = {
  watching: Play,
  plan: Bookmark,
  paused: Pause,
  completed: CheckCheck,
  dropped: XCircle,
};

/** Poster + title block that sits over the bottom of the backdrop. */
export function DetailHero({
  posterPath,
  title,
  meta,
  rating,
  badge,
  children,
}: {
  posterPath: string | null;
  title: string;
  meta: (string | null | undefined)[];
  rating?: { average: number; count: number } | null;
  badge?: string | null;
  children?: ReactNode;
}) {
  const items = meta.filter(Boolean) as string[];
  return (
    <div className="ep-fade-in px-4">
      <div className="flex items-end gap-4">
        <Poster
          path={posterPath}
          size="w342"
          title={title}
          eager
          className="aspect-[2/3] w-28 shrink-0 rounded-2xl border border-foreground/10 shadow-[0_8px_24px_rgb(0_0_0/0.5)]"
        />
        <div className="min-w-0 flex-1 pb-1">
          {badge && (
            <span className="mb-2 inline-block rounded-full border border-primary/30 bg-primary/20 px-2.5 py-0.5 text-[11px] font-bold text-primary">
              {badge}
            </span>
          )}
          <h1 className="line-clamp-3 text-2xl leading-[29px] font-extrabold tracking-[-0.015em]" dir="auto">
            {title}
          </h1>
          {items.length > 0 && <p className="mt-1.5 text-[13px] text-muted-foreground">{items.join("  ·  ")}</p>}
          {rating && rating.count > 0 && (
            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5">
              <Star className="size-3 fill-warning text-warning" />
              <span className="text-xs font-bold text-warning">{rating.average.toFixed(1)}</span>
              <span className="text-[11px] text-muted-foreground">({rating.count.toLocaleString("en-US")})</span>
            </span>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}

/** "22 of 25 watched" card with a growing bar. */
export function WatchProgress({ watched, total }: { watched: number; total: number }) {
  const { t } = useTranslation();
  const pct = total > 0 ? Math.round((watched / total) * 100) : 0;
  return (
    <div className="mt-4 rounded-2xl border border-foreground/5 bg-card px-4 py-3">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-[13px] font-semibold">{t("show.episodesWatched", { watched, total })}</span>
        <span className={cn("text-[13px] font-bold", pct === 100 ? "text-success" : "text-primary")}>{pct}%</span>
      </div>
      <ProgressBar value={watched} total={total} className="h-2" />
    </div>
  );
}

const PRIMARY_PILL =
  "flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl ep-grad-primary px-4 text-[15px] font-bold text-primary-foreground shadow-[0_6px_20px_color-mix(in_oklab,var(--primary)_35%,transparent)] transition-transform active:scale-[0.97] disabled:opacity-50";

/** Big pill showing the current status; opens the status sheet. */
export function StatusButton({ status, onClick }: { status: ShowStatus; onClick: () => void }) {
  const { t } = useTranslation();
  const Icon = STATUS_ICONS[status];
  return (
    <button
      type="button"
      onClick={() => {
        haptic("light");
        onClick();
      }}
      aria-label={`${t("show.status")}: ${t(`status.${status}`)}`}
      className={PRIMARY_PILL}
    >
      <Icon className="size-4" />
      {t(`status.${status}`)}
      <ChevronDown className="size-4 opacity-80" />
    </button>
  );
}

/** "Add to library" pill used when the title isn't tracked yet. */
export function AddButton({ label, pending, disabled, onClick }: { label: string; pending: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled || pending}
      onClick={() => {
        haptic("success");
        onClick();
      }}
      className={PRIMARY_PILL}
    >
      {pending ? <Loader2 className="size-5 animate-spin" /> : <Plus className="size-5" />}
      {label}
    </button>
  );
}

/** Status picker plus "Remove from library". */
export function StatusSheet({
  open,
  onOpenChange,
  current,
  onSelect,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: ShowStatus;
  onSelect: (status: ShowStatus) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("show.status")}>
      <div className="grid gap-1">
        {SHOW_STATUSES.map((s) => {
          const active = s === current;
          const Icon = STATUS_ICONS[s];
          return (
            <button
              key={s}
              type="button"
              onClick={() => {
                onSelect(s);
                onOpenChange(false);
              }}
              className={cn("flex items-center gap-3 rounded-xl px-2 py-3 text-start", active ? "bg-primary/15" : "active:bg-secondary")}
            >
              <Icon className={cn("size-5", active && "text-primary")} />
              <span className={cn("flex-1 text-base", active && "font-semibold text-primary")}>{t(`status.${s}`)}</span>
              {active && <Check className="size-5 text-primary" />}
            </button>
          );
        })}
        <div className="my-2 h-px bg-border" />
        <button
          type="button"
          onClick={() => {
            onOpenChange(false);
            onRemove();
          }}
          className="flex items-center gap-3 rounded-xl px-2 py-3 text-start active:bg-highlight/10"
        >
          <Trash2 className="size-5 text-highlight" />
          <span className="flex-1 text-base font-medium text-highlight">{t("show.remove")}</span>
        </button>
      </div>
    </Sheet>
  );
}
