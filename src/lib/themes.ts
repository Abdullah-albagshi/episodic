import { deriveThemeVars, isDark, normalizeHex, type ThemeColors } from "./theme-colors";

/**
 * App themes. Colours live in globals.css under [data-theme="<id>"]; this list
 * drives the picker in Settings and the browser/status-bar colour.
 */
export const THEMES = [
  // swatch: [background, primary, highlight] for the picker preview
  { id: "midnight", mode: "dark", swatch: ["#0b0b12", "#7c5cff", "#ff5c8a"] },
  { id: "noir", mode: "dark", swatch: ["#000000", "#f5c518", "#ff4f5e"] },
  { id: "ocean", mode: "dark", swatch: ["#061420", "#1fb6d0", "#ff8a5c"] },
  { id: "ember", mode: "dark", swatch: ["#120c09", "#ff7a2f", "#ffc145"] },
  { id: "daylight", mode: "light", swatch: ["#f5f4fa", "#6a4cf5", "#d92d63"] },
  { id: "sakura", mode: "light", swatch: ["#fff5f7", "#d6336c", "#7c5cff"] },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

/** A theme someone made in Settings: five colours on top of a built-in theme's status colours and radius. */
export interface CustomTheme {
  /** Always starts with "c-" so it never clashes with a built-in id. */
  id: string;
  name: string;
  /** The built-in theme it started from. */
  base: ThemeId;
  colors: ThemeColors;
  /** Saved alongside the colours so the boot script can paint them without the colour maths. */
  mode: "light" | "dark";
  vars: Record<string, string>;
}

/** What the user picked: a theme (built-in or custom id), or "auto" to follow the phone's light/dark setting. */
export type ThemePref = ThemeId | "auto" | `c-${string}`;
export const AUTO_LIGHT: ThemeId = "daylight";
export const AUTO_DARK: ThemeId = "midnight";
export const DEFAULT_THEME: ThemeId = "midnight";
export const THEME_STORAGE_KEY = "episodic.theme";
export const CUSTOM_THEMES_KEY = "episodic.custom-themes";

export function prefersDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
}

export function themeById(id: string | null | undefined) {
  return THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME)!;
}

export function isCustomId(id: string | null | undefined): id is `c-${string}` {
  return !!id && id.startsWith("c-");
}

export function loadCustomThemes(): CustomTheme[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const list = JSON.parse(localStorage.getItem(CUSTOM_THEMES_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((t) => isCustomId(t?.id) && t.vars && t.colors) : [];
  } catch {
    return [];
  }
}

export function saveCustomThemes(list: CustomTheme[]) {
  localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(list));
}

export function buildCustomTheme(input: { id?: string; name: string; base: ThemeId; colors: ThemeColors }): CustomTheme {
  return {
    id: input.id ?? `c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim(),
    base: input.base,
    colors: input.colors,
    mode: isDark(input.colors.background) ? "dark" : "light",
    vars: deriveThemeVars(input.colors),
  };
}

/** The five editable colours of a built-in theme, read from its CSS variables. */
export function builtInColors(id: ThemeId): ThemeColors {
  const probe = document.createElement("div");
  probe.dataset.theme = id;
  probe.style.display = "none";
  document.body.appendChild(probe);
  const css = getComputedStyle(probe);
  const read = (name: string, fallback: string) => normalizeHex(css.getPropertyValue(`--${name}`)) ?? fallback;
  const th = themeById(id);
  const colors: ThemeColors = {
    background: read("background", th.swatch[0]),
    card: read("card", th.swatch[0]),
    foreground: read("foreground", th.mode === "dark" ? "#f2f2f7" : "#17161f"),
    primary: read("primary", th.swatch[1]),
    highlight: read("highlight", th.swatch[2]),
  };
  probe.remove();
  return colors;
}

/** What is actually on screen for a choice: the built-in theme underneath, and light or dark. */
export interface ResolvedTheme {
  base: ThemeId;
  dark: boolean;
  custom?: CustomTheme;
}

export function resolveTheme(pref: ThemePref, customs: CustomTheme[] = loadCustomThemes()): ResolvedTheme {
  if (pref === "auto") pref = prefersDark() ? AUTO_DARK : AUTO_LIGHT;
  if (isCustomId(pref)) {
    const custom = customs.find((c) => c.id === pref);
    if (custom) return { base: themeById(custom.base).id, dark: custom.mode === "dark", custom };
    pref = DEFAULT_THEME;
  }
  const th = themeById(pref);
  return { base: th.id, dark: th.mode === "dark" };
}

const CUSTOM_VARS = Object.keys(
  deriveThemeVars({ background: "#ffffff", card: "#ffffff", foreground: "#000000", primary: "#000000", highlight: "#ffffff" }),
);

/** Sets data-theme, the dark class, custom colours and the status-bar colour. */
export function applyTheme(pref: ThemePref, customs?: CustomTheme[]): ResolvedTheme {
  const resolved = resolveTheme(pref, customs);
  if (typeof document === "undefined") return resolved;
  const root = document.documentElement;
  root.dataset.theme = resolved.base;
  root.classList.toggle("dark", resolved.dark);
  root.style.colorScheme = resolved.dark ? "dark" : "light";
  for (const name of CUSTOM_VARS) {
    const value = resolved.custom?.vars[name];
    if (value) root.style.setProperty(`--${name}`, value);
    else root.style.removeProperty(`--${name}`);
  }
  const bar = resolved.custom?.vars.background ?? themeById(resolved.base).swatch[0];
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar);
  return resolved;
}

export function savedTheme(customs: CustomTheme[] = loadCustomThemes()): ThemePref {
  const saved = typeof localStorage !== "undefined" ? localStorage.getItem(THEME_STORAGE_KEY) : null;
  if (saved === "auto") return "auto";
  if (isCustomId(saved) && customs.some((c) => c.id === saved)) return saved;
  return themeById(saved).id;
}

/**
 * Runs in <head> before the page paints, so a saved light or custom theme doesn't flash
 * the default dark one first. On a light theme the iPhone status bar switches to dark text,
 * which iOS reads when the installed app launches. Kept in sync with applyTheme by hand.
 */
export const themeBootScript = `(function(){try{
var t=${JSON.stringify(Object.fromEntries(THEMES.map((t) => [t.id, [t.mode, t.swatch[0]]])))};
var id=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
var r=document.documentElement,c=null;
if(id&&id.indexOf("c-")===0){c=(JSON.parse(localStorage.getItem(${JSON.stringify(CUSTOM_THEMES_KEY)})||"[]")||[]).filter(function(x){return x&&x.id===id})[0]||null;id=c?c.base:null;}
if(id==="auto")id=window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?${JSON.stringify(AUTO_DARK)}:${JSON.stringify(AUTO_LIGHT)};
if(!t[id])id=${JSON.stringify(DEFAULT_THEME)};
var mode=c?c.mode:t[id][0],bar=c?c.vars.background:t[id][1];
r.dataset.theme=id;r.classList.toggle("dark",mode==="dark");r.style.colorScheme=mode;
if(c)for(var k in c.vars)r.style.setProperty("--"+k,c.vars[k]);
var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",bar);
if(mode==="light"){var s=document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');if(s)s.setAttribute("content","default");}
}catch(e){}})();`;
