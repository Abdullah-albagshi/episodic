import type { ReactNode } from "react";

export function ScreenTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <header className="flex items-end gap-3 px-4 pt-3 pb-4">
      <div className="min-w-0 flex-1">
        <h1 className="text-[32px] leading-[38px] font-extrabold tracking-[-0.02em]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-muted-foreground">{subtitle}</p>}
      </div>
      {right && <div className="mb-1">{right}</div>}
    </header>
  );
}

/** Small uppercase list section header with an optional count chip. */
export function SectionHeader({ title, count, className }: { title: string; count?: number; className?: string }) {
  return (
    <h2 className={`mt-3 mb-0.5 flex items-center gap-2 ${className ?? ""}`}>
      <span className="text-xs font-bold tracking-[0.06em] text-muted-foreground uppercase">{title}</span>
      {count != null && (
        <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">{count}</span>
      )}
    </h2>
  );
}
