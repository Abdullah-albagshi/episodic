"use client";

import { ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FadeImg } from "@/components/media";
import { SegmentedTabs, type TabItem } from "@/components/SegmentedTabs";
import { Shimmer } from "@/components/States";
import { hasInAppHistory } from "@/lib/nav";
import { cn } from "@/lib/utils";

/** Height of the compact top bar, under the status bar. */
const TOP_BAR = 52;

/** Go back inside the app, or to Home when the page was opened directly (a link, a reload). */
export function useGoBack() {
  const router = useRouter();
  return () => {
    if (hasInAppHistory()) router.back();
    else router.replace("/");
  };
}

export function BackButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("common.back")}
      className="grid size-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur-sm transition-transform active:scale-90"
    >
      <ChevronLeft className="size-6 rtl:rotate-180" />
    </button>
  );
}

/**
 * Shared scaffold for the show and movie pages. The whole page scrolls as one (the window
 * scrolls, so iPhone momentum and the status-bar tap work). As you scroll:
 *  - the backdrop parallaxes away,
 *  - a compact top bar fades in with the title,
 *  - the tab bar sticks under that top bar once it reaches it.
 */
export function CollapsibleDetail<T extends string>({
  title,
  backdrop,
  hero,
  tabs,
  tab,
  onTabChange,
  topBarRight,
  children,
}: {
  title: string;
  backdrop: string | null;
  hero: ReactNode;
  tabs?: readonly TabItem<T>[];
  tab?: T;
  onTabChange?: (tab: T) => void;
  topBarRight?: ReactNode;
  children: ReactNode;
}) {
  const goBack = useGoBack();
  const backdropRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const barH = barRef.current?.offsetHeight ?? TOP_BAR;
      const y = window.scrollY;
      const el = backdropRef.current;
      if (el) {
        const h = el.offsetHeight;
        // Parallax: the image moves at half speed while the page scrolls over it.
        el.firstElementChild?.setAttribute("style", `transform: translate3d(0, ${Math.min(y, h) * 0.45}px, 0)`);
        setCollapsed(y > h - barH - 40);
      }
      const tabsEl = tabsRef.current;
      if (tabsEl) setPinned(tabsEl.getBoundingClientRect().top <= barH + 1);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  function changeTab(next: T) {
    if (!onTabChange || next === tab) return;
    onTabChange(next);
    // When the tab bar is pinned, land at the top of the new tab instead of deep in a list.
    const el = tabsRef.current;
    if (el && pinned) {
      requestAnimationFrame(() => {
        const top = el.getBoundingClientRect().top + window.scrollY - (barRef.current?.offsetHeight ?? TOP_BAR);
        window.scrollTo({ top });
      });
    }
  }

  return (
    <div className="relative min-h-dvh pb-[calc(env(safe-area-inset-bottom)+32px)]">
      {/* Compact top bar: transparent over the backdrop, solid once collapsed. */}
      <div
        ref={barRef}
        className={cn(
          "pt-safe fixed inset-x-0 top-0 z-30 mx-auto max-w-2xl transition-colors duration-200",
          collapsed ? "bg-background" : "bg-transparent",
          collapsed && !pinned && "border-b border-border",
        )}
      >
        <div className="flex items-center gap-2.5 px-3" style={{ height: TOP_BAR }}>
          <BackButton onClick={goBack} />
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className={cn(
              "min-w-0 flex-1 truncate text-center text-[17px] font-bold transition-[opacity,transform] duration-200",
              collapsed ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0",
            )}
            dir="auto"
          >
            {title}
          </button>
          <div className="flex min-w-10 justify-end">{topBarRight}</div>
        </div>
      </div>

      <div ref={backdropRef} className="relative h-[clamp(240px,72vw,420px)] overflow-hidden bg-card">
        <div className="absolute inset-0 will-change-transform">
          {backdrop ? (
            <FadeImg src={backdrop} className="size-full" eager />
          ) : (
            <div className="size-full bg-gradient-to-b from-primary/35 to-card" />
          )}
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-background/55 to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,transparent_35%,color-mix(in_oklab,var(--background)_70%,transparent)_75%,var(--background))]" />
      </div>

      <div className="relative -mt-[clamp(91px,27vw,160px)]">{hero}</div>

      {tabs && tab && onTabChange && (
        <div
          ref={tabsRef}
          className="sticky z-20 mt-5 bg-background"
          style={{ top: `calc(env(safe-area-inset-top) + ${TOP_BAR}px)` }}
        >
          <SegmentedTabs tabs={tabs} value={tab} onChange={changeTab} />
        </div>
      )}
      {children}
    </div>
  );
}

/** Layout-matched skeleton of the whole detail page (used while loading). */
export function DetailSkeleton({ withProgress = true, onBack }: { withProgress?: boolean; onBack: () => void }) {
  return (
    <div className="min-h-dvh" role="status" aria-label="Loading">
      <div className="pt-safe fixed inset-x-0 top-0 z-30 mx-auto max-w-2xl">
        <div className="flex items-center px-3" style={{ height: TOP_BAR }}>
          <BackButton onClick={onBack} />
        </div>
      </div>
      <Shimmer className="h-[clamp(240px,72vw,420px)] rounded-none" />
      <div className="relative -mt-[clamp(91px,27vw,160px)] px-4">
        <div className="flex items-end gap-4">
          <Shimmer className="aspect-[2/3] w-28 rounded-2xl" />
          <div className="grid flex-1 gap-2 pb-1">
            <Shimmer className="h-6 w-[85%]" />
            <Shimmer className="h-3.5 w-[60%]" />
            <Shimmer className="h-[18px] w-[70px] rounded-full" />
          </div>
        </div>
        {withProgress && <Shimmer className="mt-4 h-[62px] rounded-2xl" />}
        <Shimmer className="mt-3 h-12 rounded-2xl" />
      </div>
    </div>
  );
}
