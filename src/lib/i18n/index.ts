import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import ar from "./ar.json";
import en from "./en.json";

export type AppLocale = "en" | "ar";
export const LOCALES: AppLocale[] = ["en", "ar"];

export function deviceLocale(): AppLocale {
  if (typeof navigator === "undefined") return "en";
  return navigator.language?.toLowerCase().startsWith("ar") ? "ar" : "en";
}

/** Sets <html lang/dir> so Tailwind's logical utilities (ms-, pe-, start-…) flip for Arabic. */
export function applyDir(locale: AppLocale) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
}

// Initialised synchronously in English so the server render and first client render match;
// the saved/device locale is applied right after mount (see Providers).
if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: { en: { translation: en }, ar: { translation: ar } },
    lng: "en",
    fallbackLng: "en",
    interpolation: { escapeValue: false },
  });
}

export async function setAppLocale(locale: AppLocale) {
  if (i18n.language !== locale) await i18n.changeLanguage(locale);
  applyDir(locale);
  try {
    localStorage.setItem("episodic.locale", locale);
  } catch {
    // private mode
  }
}

export default i18n;
