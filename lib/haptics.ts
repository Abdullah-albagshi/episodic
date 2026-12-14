import { Platform } from "react-native";

/**
 * Small haptics wrapper. Uses expo-haptics on iOS/Android, falls back to the
 * Vibration API on web where it exists (Android Chrome), and is a silent no-op
 * everywhere else (iOS Safari has no web vibration).
 */
type Kind = "selection" | "light" | "medium" | "success" | "warning" | "error";

let Haptics: typeof import("expo-haptics") | null = null;
if (Platform.OS !== "web") {
  try {
    Haptics = require("expo-haptics");
  } catch {
    Haptics = null;
  }
}

const WEB_PATTERN: Record<Kind, number | number[]> = {
  selection: 5,
  light: 8,
  medium: 14,
  success: [10, 40, 14],
  warning: [16, 50, 16],
  error: [20, 40, 20, 40, 20],
};

export function haptic(kind: Kind = "light") {
  try {
    if (Haptics) {
      switch (kind) {
        case "selection":
          void Haptics.selectionAsync();
          return;
        case "light":
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          return;
        case "medium":
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          return;
        case "success":
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success
          );
          return;
        case "warning":
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Warning
          );
          return;
        case "error":
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          return;
      }
    }
    if (
      Platform.OS === "web" &&
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate(WEB_PATTERN[kind]);
    }
  } catch {
    // Haptics are a nicety; never let them break a tap.
  }
}
