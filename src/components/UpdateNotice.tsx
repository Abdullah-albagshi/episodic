"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import i18n from "@/lib/i18n";

const CURRENT_BUILD = process.env.NEXT_PUBLIC_BUILD_ID;
const TOAST_ID = "app-update";
const POLL_MS = 15 * 60_000;
const MIN_GAP_MS = 30_000;

async function latestBuild(): Promise<string | null> {
  try {
    const res = await fetch(`/api/version?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { build?: string };
    return data.build || null;
  } catch {
    return null;
  }
}

async function applyUpdate() {
  // Pick up a changed service worker too, then load the new deploy.
  const reg = await navigator.serviceWorker?.getRegistration("/").catch(() => undefined);
  await reg?.update().catch(() => {});
  // The service worker opens pages from a saved copy; drop it so the reload fetches the new deploy.
  await window.caches?.delete("pages").catch(() => false);
  window.location.reload();
}

/**
 * A Home Screen app on iPhone keeps running the old deploy until it is force-closed.
 * This checks for a newer deploy whenever the app comes back to the foreground (and every
 * 15 minutes while open) and shows a lasting "New version available · Update" toast.
 */
export function UpdateNotice() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !CURRENT_BUILD) return;
    let lastCheck = 0;
    let shown = false;

    const check = async () => {
      if (shown || document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastCheck < MIN_GAP_MS) return;
      lastCheck = now;
      const build = await latestBuild();
      if (!build || build === CURRENT_BUILD || shown) return;
      shown = true;
      toast(i18n.t("update.available"), {
        id: TOAST_ID,
        description: i18n.t("update.description"),
        duration: Infinity,
        closeButton: false,
        action: { label: i18n.t("update.action"), onClick: () => void applyUpdate() },
      });
    };

    void check();
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("pageshow", onVisible);
    const timer = window.setInterval(onVisible, POLL_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
