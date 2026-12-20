"use client";

import { CalendarDays, Home, Library, Search, UserCircle } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { setAppBadge } from "@/lib/app-badge";
import { newEpisodeCount } from "@/lib/badge";
import { noteNavigation } from "@/lib/nav";
import { haptic } from "@/lib/haptics";
import { useUpcoming } from "@/lib/queries";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/", key: "tabs.home", icon: Home },
  { href: "/upcoming", key: "tabs.upcoming", icon: CalendarDays },
  { href: "/search", key: "tabs.search", icon: Search },
  { href: "/library", key: "tabs.library", icon: Library },
  { href: "/you", key: "tabs.you", icon: UserCircle },
] as const;

/** Pages that open full screen over the tabs, like a pushed screen in a native app. */
const FULL_SCREEN = ["/show", "/movie", "/import"];

/** New episodes from the last week that aren't watched yet: the app icon badge and the Upcoming dot. */
export function useNewEpisodeCount() {
  const { data } = useUpcoming();
  return data ? newEpisodeCount(data) : 0;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const fresh = useNewEpisodeCount();
  useEffect(() => setAppBadge(fresh), [fresh]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else noteNavigation();
  }, [pathname]);

  // One tree for every page (only classes change), so pages the router keeps alive in the
  // background aren't remounted when a full-screen page opens and closes.
  const fullScreen = FULL_SCREEN.some((p) => pathname.startsWith(p));

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <main className={cn("flex-1", !fullScreen && "pt-safe pb-[calc(76px+env(safe-area-inset-bottom))]")}>{children}</main>
      <nav
        hidden={fullScreen}
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-foreground/[0.06] bg-card/95 backdrop-blur-md">
        <ul className="mx-auto grid max-w-2xl grid-cols-5">
          {TABS.map(({ href, key, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            const dot = href === "/upcoming" && fresh > 0;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => !active && haptic("selection")}
                  className={cn(
                    "flex flex-col items-center gap-1 px-0.5 pt-2 pb-1 text-[11px] leading-tight font-semibold transition-colors active:scale-95",
                    active ? "text-tab-active" : "text-muted-foreground/80 hover:text-foreground",
                  )}
                >
                  <span className={cn("relative rounded-full px-4 py-1 transition-colors", active && "bg-tab-active/15")}>
                    <Icon className="size-[22px]" strokeWidth={active ? 2.4 : 2} />
                    {dot && (
                      <span className="absolute -top-0.5 end-2 min-w-[18px] rounded-full bg-highlight px-1 text-center text-[10px] leading-[18px] font-bold text-highlight-foreground">
                        {fresh > 99 ? "99+" : fresh}
                      </span>
                    )}
                  </span>
                  <span className="max-w-full truncate">{t(key)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
