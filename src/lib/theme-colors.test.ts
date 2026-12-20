import { describe, expect, it } from "vitest";
import { contrast, contrastChecks, deriveThemeVars, fixContrast, isDark, normalizeHex, type ThemeColors } from "./theme-colors";

const midnight: ThemeColors = { background: "#0b0b12", card: "#15151f", foreground: "#f2f2f7", primary: "#7c5cff", highlight: "#ff5c8a" };
const daylight: ThemeColors = { background: "#f5f4fa", card: "#ffffff", foreground: "#17161f", primary: "#6a4cf5", highlight: "#d92d63" };

describe("theme colours", () => {
  it("normalizes hex input", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex(" 14b8a6 ")).toBe("#14b8a6");
    expect(normalizeHex("#12345")).toBeNull();
  });

  it("matches the WCAG contrast of black on white", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrast("#777777", "#777777")).toBeCloseTo(1, 5);
  });

  it("tells light from dark backgrounds", () => {
    expect(isDark("#0a0d0d")).toBe(true);
    expect(isDark("#f5f4fa")).toBe(false);
  });

  it("passes every check for the built-in colours", () => {
    expect(contrastChecks(midnight).every((c) => c.ok)).toBe(true);
    expect(contrastChecks(daylight).every((c) => c.ok)).toBe(true);
  });

  it("fixes unreadable text, keeping it on the readable side", () => {
    const bad = { ...daylight, foreground: "#eeeeee", primary: "#fff0e0" };
    expect(contrastChecks(bad).some((c) => !c.ok)).toBe(true);
    const fixed = fixContrast(bad);
    expect(contrastChecks(fixed).every((c) => c.ok)).toBe(true);
    expect(fixed.background).toBe(bad.background);
  });

  it("fixes text on a dark theme by lightening it", () => {
    const bad: ThemeColors = { background: "#101820", card: "#18222c", foreground: "#303a44", primary: "#203040", highlight: "#223344" };
    const fixed = fixContrast(bad);
    expect(contrastChecks(fixed).every((c) => c.ok)).toBe(true);
  });

  it("derives readable button and faded text", () => {
    const vars = deriveThemeVars({ ...daylight, primary: "#ffd23f" });
    expect(contrast(vars["primary-foreground"], "#ffd23f")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(vars["muted-foreground"], vars.muted)).toBeGreaterThanOrEqual(4.5);
  });
});
