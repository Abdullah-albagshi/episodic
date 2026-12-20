/**
 * Short vibration on taps where the browser supports it (Android Chrome).
 * iPhone web apps can't vibrate, so it is a silent no-op there; press
 * animations carry the feedback instead.
 */
type Kind = "selection" | "light" | "medium" | "success" | "warning" | "error";

const PATTERN: Record<Kind, number | number[]> = {
  selection: 5,
  light: 8,
  medium: 14,
  success: [10, 40, 14],
  warning: [16, 50, 16],
  error: [20, 40, 20, 40, 20],
};

export function haptic(kind: Kind = "light") {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(PATTERN[kind]);
    }
  } catch {
    // Haptics are a nicety; never let them break a tap.
  }
}
