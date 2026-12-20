"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

export type TabItem<T extends string> = { key: T; label: string; badge?: number };

/**
 * A row of tabs with an indicator that slides to the selected one.
 * "underline" for page sections, "segmented" for a pill switch.
 */
export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  variant = "underline",
  className,
}: {
  tabs: readonly TabItem<T>[];
  value: T;
  onChange: (key: T) => void;
  variant?: "underline" | "segmented";
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);
  const index = Math.max(0, tabs.findIndex((t) => t.key === value));

  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[index];
      if (el) setBox({ x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    const parent = refs.current[index]?.parentElement;
    if (parent) ro.observe(parent);
    return () => ro.disconnect();
  }, [index, tabs]);

  const segmented = variant === "segmented";
  return (
    <div
      role="tablist"
      className={cn(
        "relative flex",
        segmented ? "rounded-full bg-secondary p-1" : "gap-6 border-b border-foreground/5 px-4",
        className,
      )}
    >
      {box && (
        <span
          aria-hidden
          className={cn(
            "absolute transition-[transform,width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]",
            segmented ? "inset-y-1 rounded-full bg-primary/25" : "bottom-0 h-[3px] rounded-full bg-primary",
          )}
          style={{ left: 0, width: box.w, transform: `translateX(${box.x}px)` }}
        />
      )}
      {tabs.map((tab, i) => {
        const active = tab.key === value;
        return (
          <button
            key={tab.key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (active) return;
              haptic("selection");
              onChange(tab.key);
            }}
            className={cn(
              "relative z-10 flex items-center justify-center gap-1.5 text-[15px] font-semibold transition-colors",
              segmented ? "flex-1 rounded-full py-1.5 text-sm" : "py-3",
              active ? (segmented ? "text-foreground" : "text-foreground") : "text-muted-foreground",
            )}
          >
            {tab.label}
            {tab.badge != null && tab.badge > 0 && (
              <span className="rounded-full bg-highlight px-1.5 text-[11px] leading-[18px] font-bold text-highlight-foreground">
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
