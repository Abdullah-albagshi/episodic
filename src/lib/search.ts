/** Folds Arabic letter variants and diacritics, Arabic-Indic digits and case, so "احمد" finds "أحمد". */
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, "") // Latin accents, harakat, tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, " ")
    .trim();
}

/** Every word of the query appears somewhere in the fields. */
export function matches(query: string, fields: (string | number | null | undefined)[]): boolean {
  const words = normalizeText(query).split(" ").filter(Boolean);
  if (!words.length) return false;
  const hay = normalizeText(fields.filter((f) => f != null).join(" "));
  return words.every((w) => hay.includes(w));
}
