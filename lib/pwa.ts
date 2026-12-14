import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";

/**
 * "Install app" support for the web build (an installable PWA).
 *
 * On native this is inert: `mode` is always "unavailable", so callers can
 * render nothing without any platform checks of their own.
 *
 * - "prompt": Chrome / Edge / Android gave us an install prompt to show.
 * - "ios": Safari on iPhone/iPad has no prompt API; the user must use
 *   Share → Add to Home Screen, so we show instructions instead.
 * - "installed": already running as an installed app.
 * - "unavailable": native, or a browser that can't install right now.
 */
export type InstallMode = "prompt" | "ios" | "installed" | "unavailable";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type PwaWindow = Window & {
  __episodicInstallPrompt?: BeforeInstallPromptEvent | null;
};

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia?.("(display-mode: standalone)").matches === true
  );
}

function isIOS(): boolean {
  const ua = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    // iPadOS reports itself as a Mac with touch.
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function currentMode(): InstallMode {
  if (Platform.OS !== "web" || typeof window === "undefined") {
    return "unavailable";
  }
  if (isStandalone()) return "installed";
  if ((window as PwaWindow).__episodicInstallPrompt) return "prompt";
  if (isIOS()) return "ios";
  return "unavailable";
}

export function useInstallPrompt() {
  const [mode, setMode] = useState<InstallMode>(currentMode);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const refresh = () => setMode(currentMode());
    const onInstalled = () => {
      (window as PwaWindow).__episodicInstallPrompt = null;
      setMode("installed");
    };
    window.addEventListener("episodic-installable", refresh);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("episodic-installable", refresh);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (Platform.OS !== "web") return;
    const w = window as PwaWindow;
    const evt = w.__episodicInstallPrompt;
    if (!evt) return;
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    // A prompt event can only be used once.
    w.__episodicInstallPrompt = null;
    setMode(outcome === "accepted" ? "installed" : currentMode());
  }, []);

  return { mode, install };
}
