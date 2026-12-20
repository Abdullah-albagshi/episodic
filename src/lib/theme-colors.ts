/**
 * Colour maths for themes people make themselves: contrast checks (WCAG 2) and
 * deriving the full set of tokens from the five colours they pick.
 */

export interface ThemeColors {
  background: string;
  card: string;
  foreground: string;
  primary: string;
  /** The pink of "new" badges and accents. */
  highlight: string;
}

export const COLOR_KEYS = ["background", "card", "foreground", "primary", "highlight"] as const;

/** WCAG AA for normal text, and the lower bar for large text, icons and borders. */
export const AA_TEXT = 4.5;
export const AA_LARGE = 3;

type Rgb = [number, number, number];

/** Accepts #rgb or #rrggbb (with or without #); returns #rrggbb lower-case, or null. */
export function normalizeHex(value: string): string | null {
  let v = value.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(v)) v = v.replace(/./g, (c) => c + c);
  return /^[0-9a-f]{6}$/.test(v) ? `#${v}` : null;
}

function toRgb(hex: string): Rgb {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("")}`;
}

/** Blends a towards b; amount 0 is a, 1 is b. */
export function mix(a: string, b: string, amount: number): string {
  const x = toRgb(a);
  const y = toRgb(b);
  return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * amount) as Rgb);
}

export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** A theme is dark when its background is closer to black than to white. */
export function isDark(background: string): boolean {
  return contrast(background, "#000000") < contrast(background, "#ffffff");
}

/** Black or white, whichever reads better on the given colour. */
export function readableOn(bg: string): string {
  return contrast(bg, "#000000") >= contrast(bg, "#ffffff") ? "#0b0b0b" : "#ffffff";
}

/**
 * Moves `color` towards black or white (whichever the backgrounds need) just far
 * enough that it reaches `target` contrast against every background.
 */
export function ensureContrast(color: string, backgrounds: string[], target: number): string {
  const ok = (c: string) => backgrounds.every((bg) => contrast(c, bg) >= target);
  if (ok(color)) return color;
  const toward = isDark(backgrounds[0]) ? "#ffffff" : "#000000";
  for (let step = 1; step <= 20; step++) {
    const next = mix(color, toward, step / 20);
    if (ok(next)) return next;
  }
  return toward;
}

export interface ContrastCheck {
  key: "text" | "textOnCard" | "faded" | "button" | "main";
  ratio: number;
  min: number;
  ok: boolean;
}

/** The pairs people actually read in the app, with the bar each one has to clear. */
export function contrastChecks(c: ThemeColors): ContrastCheck[] {
  const vars = deriveThemeVars(c);
  const rows: [ContrastCheck["key"], string, string, number][] = [
    ["text", c.foreground, c.background, AA_TEXT],
    ["textOnCard", c.foreground, c.card, AA_TEXT],
    ["faded", vars["muted-foreground"], c.card, AA_TEXT],
    ["button", vars["primary-foreground"], c.primary, AA_TEXT],
    ["main", c.primary, c.card, AA_LARGE],
  ];
  return rows.map(([key, fg, bg, min]) => {
    const ratio = contrast(fg, bg);
    return { key, ratio, min, ok: ratio >= min };
  });
}

/** Adjusts the text and main colours (keeping their hue) until every check passes. */
export function fixContrast(c: ThemeColors): ThemeColors {
  const foreground = ensureContrast(c.foreground, [c.background, c.card], AA_TEXT + 1.5);
  const primary = ensureContrast(c.primary, [c.card, c.background], AA_LARGE);
  return { ...c, foreground, primary };
}

/**
 * The full token set for a custom theme, as CSS variable names without the leading "--".
 * Status colours (destructive, success, warning, info) and radius come from the theme it
 * started from, through data-theme.
 */
export function deriveThemeVars(c: ThemeColors): Record<string, string> {
  const dark = isDark(c.background);
  const soft = mix(c.card, c.foreground, dark ? 0.07 : 0.06);
  const border = mix(c.background, c.foreground, dark ? 0.14 : 0.14);
  // Faded text: halfway to the background, then pulled back until it still reads on cards and soft fills.
  const muted = ensureContrast(mix(c.foreground, c.background, 0.42), [c.card, c.background, soft], AA_TEXT);
  return {
    background: c.background,
    foreground: c.foreground,
    card: c.card,
    "card-foreground": c.foreground,
    popover: mix(c.card, c.foreground, 0.03),
    "popover-foreground": c.foreground,
    primary: c.primary,
    "primary-foreground": readableOn(c.primary),
    secondary: soft,
    "secondary-foreground": c.foreground,
    muted: soft,
    "muted-foreground": muted,
    accent: mix(c.card, c.primary, dark ? 0.12 : 0.08),
    "accent-foreground": c.foreground,
    highlight: c.highlight,
    "highlight-foreground": readableOn(c.highlight),
    // The active tab icon: the main colour, nudged until it reads on the tab bar.
    "tab-active": ensureContrast(c.primary, [c.card], AA_LARGE),
    border,
    input: mix(c.background, c.foreground, dark ? 0.18 : 0.18),
    ring: c.primary,
  };
}
