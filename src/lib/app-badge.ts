/**
 * The number on the Home Screen app icon (iPhone 16.4+ when added to the Home Screen,
 * Android and desktop installed apps). Silently does nothing where unsupported.
 */
export function setAppBadge(count: number) {
  if (typeof navigator === "undefined") return;
  const nav = navigator as Navigator & {
    setAppBadge?: (n?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  if (count > 0) void nav.setAppBadge?.(count).catch(() => {});
  else void nav.clearAppBadge?.().catch(() => {});
}
