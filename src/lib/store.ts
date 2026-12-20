import { create } from "zustand";
import { getSetting, setSetting } from "./db";
import { deviceLocale, setAppLocale, type AppLocale } from "./i18n";
import {
  applyTheme,
  DEFAULT_THEME,
  loadCustomThemes,
  saveCustomThemes,
  savedTheme,
  THEME_STORAGE_KEY,
  type CustomTheme,
  type ThemeId,
  type ThemePref,
} from "./themes";
import type { ShowStatus } from "./types";

export const TMDB_KEY_SETTING = "tmdb_api_key";

/**
 * App-wide TMDB key baked in at build time (NEXT_PUBLIC_TMDB_API_KEY), so
 * nobody has to bring their own. A key saved in Settings overrides it.
 */
export const BUILT_IN_TMDB_KEY =
  process.env.NEXT_PUBLIC_TMDB_API_KEY?.trim() || null;
export const hasBuiltInTmdbKey = BUILT_IN_TMDB_KEY != null;
export const LIBRARY_VIEW_SETTING = "library_view";
export const SKIP_EPISODE_PROMPT_SETTING = "skip_episode_prompt";
export const LOCALE_SETTING = "locale";

export type LibraryFilter = "all" | ShowStatus;

/** How the Library screen lays out shows. */
export type LibraryView = "grid" | "list" | "compact";

/** "ask" = prompt when skipping; "never" = always mark previous without asking. */
export type SkipEpisodePrompt = "ask" | "never";

const LIBRARY_VIEWS: LibraryView[] = ["grid", "list", "compact"];

interface AppState {
  /** The user's own TMDB key (v3 key or v4 token), if they saved one. */
  apiKey: string | null;
  /** True once we've read the key from persistent storage at least once. */
  hydrated: boolean;
  /** Currently selected filter on the Library screen. */
  libraryFilter: LibraryFilter;
  /** Currently selected layout on the Library screen. */
  libraryView: LibraryView;
  /** Whether to prompt when the user skips earlier episodes. */
  skipEpisodePrompt: SkipEpisodePrompt;
  /** UI language. */
  locale: AppLocale;
  /** Chosen theme: built-in id, custom id or "auto". Kept on this device only. */
  theme: ThemePref;
  /** The built-in theme underneath what's showing ("auto" and custom themes resolved). */
  resolved: ThemeId;
  dark: boolean;
  /** Themes made on this device. */
  customThemes: CustomTheme[];

  hydrate: () => Promise<void>;
  setApiKey: (key: string) => Promise<void>;
  setLibraryFilter: (filter: LibraryFilter) => void;
  setLibraryView: (view: LibraryView) => void;
  setSkipEpisodePrompt: (value: SkipEpisodePrompt) => Promise<void>;
  setLocale: (locale: AppLocale) => Promise<void>;
  setTheme: (theme: ThemePref) => void;
  /** Adds or replaces a custom theme and switches to it. */
  saveCustomTheme: (theme: CustomTheme) => void;
  deleteCustomTheme: (id: string) => void;
}

/**
 * Global client-side state. Server/DB state lives in React Query; this store is
 * only for values that are shared across screens and change independently of a
 * fetch: the TMDB key, the library filter, language and theme.
 */
export const useAppStore = create<AppState>((set, get) => ({
  apiKey: null,
  hydrated: false,
  libraryFilter: "all",
  libraryView: "grid",
  skipEpisodePrompt: "ask",
  locale: "en",
  theme: DEFAULT_THEME,
  resolved: DEFAULT_THEME,
  dark: true,
  customThemes: [],

  hydrate: async () => {
    const [key, view, skipPrompt, savedLocale] = await Promise.all([
      getSetting(TMDB_KEY_SETTING),
      getSetting(LIBRARY_VIEW_SETTING),
      getSetting(SKIP_EPISODE_PROMPT_SETTING),
      getSetting(LOCALE_SETTING),
    ]);
    const locale: AppLocale =
      savedLocale === "ar" || savedLocale === "en" ? savedLocale : deviceLocale();
    await setAppLocale(locale);
    const customThemes = loadCustomThemes();
    const theme = savedTheme(customThemes);
    const { base, dark } = applyTheme(theme, customThemes);
    // "Auto" follows the phone switching between light and dark.
    window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (get().theme !== "auto") return;
      const next = applyTheme("auto");
      set({ resolved: next.base, dark: next.dark });
    });
    set({
      theme,
      resolved: base,
      dark,
      customThemes,
      apiKey: key,
      libraryView: LIBRARY_VIEWS.includes(view as LibraryView)
        ? (view as LibraryView)
        : "grid",
      skipEpisodePrompt: skipPrompt === "never" ? "never" : "ask",
      locale,
      hydrated: true,
    });
  },

  setApiKey: async (key: string) => {
    const trimmed = key.trim();
    await setSetting(TMDB_KEY_SETTING, trimmed);
    set({ apiKey: trimmed });
  },

  setLibraryFilter: (filter) => set({ libraryFilter: filter }),

  setLibraryView: (view) => {
    set({ libraryView: view });
    void setSetting(LIBRARY_VIEW_SETTING, view);
  },

  setSkipEpisodePrompt: async (value) => {
    await setSetting(SKIP_EPISODE_PROMPT_SETTING, value);
    set({ skipEpisodePrompt: value });
  },

  setLocale: async (locale) => {
    await setSetting(LOCALE_SETTING, locale);
    await setAppLocale(locale);
    set({ locale });
  },

  setTheme: (theme) => {
    const { base, dark } = applyTheme(theme, get().customThemes);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    set({ theme, resolved: base, dark });
  },

  saveCustomTheme: (custom) => {
    const list = get().customThemes;
    const customThemes = list.some((c) => c.id === custom.id)
      ? list.map((c) => (c.id === custom.id ? custom : c))
      : [...list, custom];
    saveCustomThemes(customThemes);
    set({ customThemes });
    get().setTheme(custom.id as ThemePref);
  },

  deleteCustomTheme: (id) => {
    const customThemes = get().customThemes.filter((c) => c.id !== id);
    saveCustomThemes(customThemes);
    set({ customThemes });
    if (get().theme === id) get().setTheme((customThemes.at(-1)?.id as ThemePref) ?? DEFAULT_THEME);
  },
}));

/** Key the TMDB client should use: the user's own, else the built-in one. */
export const getApiKey = (): string | null =>
  useAppStore.getState().apiKey || BUILT_IN_TMDB_KEY;

/** Whether TMDB calls can be made (user key or built-in key). */
export const useHasTmdbKey = (): boolean =>
  useAppStore((s) => !!s.apiKey) || hasBuiltInTmdbKey;
