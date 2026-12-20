import { describe, expect, it } from "vitest";
import { matches, normalizeText } from "./search";

describe("search", () => {
  it("folds Arabic variants and digits", () => {
    expect(normalizeText("أحمد  الكبيرة")).toBe("احمد الكبيره");
    expect(normalizeText("مُكيّف ١٢")).toBe("مكيف 12");
  });
  it("needs every word", () => {
    expect(matches("panda milk", ["Milk", "Panda"])).toBe(true);
    expect(matches("panda eggs", ["Milk", "Panda"])).toBe(false);
    expect(matches("  ", ["x"])).toBe(false);
    expect(matches("فاتوره", ["فاتورة الكهرباء"])).toBe(true);
  });
});
