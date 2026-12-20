"use client";

import { RotateCw, type LucideIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn, errorMessage } from "@/lib/utils";

/**
 * What the app shows while it starts: the app icon on the dark background, like the iPhone
 * splash, so a launch goes splash, then the page. A thin bar appears if it takes over a second.
 */
export function LaunchScreen() {
  return (
    <div className="fixed inset-0 grid place-items-center bg-background" role="status" aria-label="Loading">
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-512.png" alt="" className="block w-[42vw] max-w-48" />
        <div className="launch-bar absolute inset-x-8 top-full mt-2 h-1 overflow-hidden rounded-full bg-primary/15" aria-hidden />
      </div>
    </div>
  );
}

function StateIcon({ icon: Icon, tone = "primary" }: { icon: LucideIcon; tone?: "primary" | "destructive" }) {
  const color = tone === "primary" ? "text-primary" : "text-destructive";
  const bg = tone === "primary" ? "bg-primary" : "bg-destructive";
  return (
    <div className="relative mb-5 grid size-24 place-items-center">
      <span className={cn("absolute inset-0 rounded-full opacity-[0.08]", bg)} />
      <span className={cn("absolute inset-3 rounded-full opacity-[0.12]", bg)} />
      <span
        className={cn(
          "relative grid size-14 place-items-center rounded-[20px] border",
          tone === "primary" ? "border-primary/25 bg-primary/15" : "border-destructive/25 bg-destructive/15",
        )}
      >
        <Icon className={cn("size-6", color)} />
      </span>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  subtitle,
  action,
  compact = false,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cn("ep-fade-in flex flex-col items-center px-8 text-center", compact ? "py-10" : "py-16")}>
      <StateIcon icon={icon} />
      <p className="text-lg font-bold">{title}</p>
      {subtitle && <p className="mt-1.5 max-w-xs text-sm leading-5 text-muted-foreground">{subtitle}</p>}
      {action && <div className="mt-6 w-full max-w-xs">{action}</div>}
    </div>
  );
}

export function ErrorState({
  icon,
  title,
  error,
  onRetry,
  compact = false,
}: {
  icon?: LucideIcon;
  title: string;
  error?: unknown;
  onRetry?: () => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn("ep-fade-in flex flex-col items-center px-8 text-center", compact ? "py-10" : "py-16")} role="alert">
      <StateIcon icon={icon ?? RotateCw} tone="destructive" />
      <p className="text-lg font-bold">{title}</p>
      <p className="mt-1.5 max-w-xs text-sm leading-5 text-muted-foreground">{errorMessage(error, t("common.tryAgainHint"))}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-6 rounded-full px-5" onClick={onRetry}>
          <RotateCw /> {t("common.tryAgain")}
        </Button>
      )}
    </div>
  );
}

/** A shimmering placeholder block. */
export function Shimmer({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div aria-hidden className={cn("ep-shimmer rounded-lg", className)} style={style} />;
}

/** Same footprint as an EpisodeProgressCard, so nothing moves when data arrives. */
export function ProgressCardSkeleton() {
  return (
    <div className="flex overflow-hidden rounded-3xl border border-foreground/5 bg-card">
      <Shimmer className="min-h-[136px] w-[88px] rounded-none" />
      <div className="flex flex-1 flex-col justify-between gap-2 p-3">
        <Shimmer className="h-4 w-2/3" />
        <Shimmer className="h-[60px] rounded-2xl" />
        <Shimmer className="h-1.5 rounded-full" />
      </div>
    </div>
  );
}

export function RowSkeleton() {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-card p-2.5">
      <Shimmer className="h-[72px] w-12 rounded-lg" />
      <div className="grid flex-1 gap-2">
        <Shimmer className="h-4 w-3/5" />
        <Shimmer className="h-3 w-2/5" />
      </div>
    </div>
  );
}

export function EpisodeRowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <Shimmer className="h-[63px] w-28 rounded-xl" />
      <div className="grid flex-1 gap-2">
        <Shimmer className="h-3 w-16" />
        <Shimmer className="h-4 w-3/4" />
      </div>
      <Shimmer className="size-[30px] rounded-full" />
    </div>
  );
}

export function PosterGridSkeleton({ count = 9 }: { count?: number }) {
  return (
    <div className="grid grid-cols-3 gap-3" role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="grid gap-1.5">
          <Shimmer className="aspect-[2/3] rounded-2xl" />
          <Shimmer className="h-3 w-4/5" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({ count = 4, render }: { count?: number; render: (i: number) => ReactNode }) {
  return (
    <div className="grid gap-3" role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} style={{ opacity: 1 - i * 0.12 }}>
          {render(i)}
        </div>
      ))}
    </div>
  );
}
