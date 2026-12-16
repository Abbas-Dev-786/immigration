import { describe, expect, it } from "vitest";

import {
  detectScript,
  normalizeNameTokens,
  normalizeScript,
  normalizeUnicode,
  stripDiacritics,
  tokenize,
} from "@/lib/normalization/text";

describe("text normalization", () => {
  it("tokenizes names and places into lower-cased tokens", () => {
    expect(tokenize("M RAHIMI")).toEqual(["m", "rahimi"]);
    expect(tokenize("Kabul, Afghanistan")).toEqual(["kabul", "afghanistan"]);
    expect(tokenize("Maryam Rahimee")).toEqual(["maryam", "rahimee"]);
  });

  it("tokenizes Persian script and folds Arabic/Persian letter variants", () => {
    expect(tokenize("مریم رحیمی")).toEqual(["مریم", "رحیمی"]);
    // Arabic yeh/kaf → Persian yeh/kaf; alef variants → bare alef
    expect(normalizeScript("مريم رحيمي")).toBe("مریم رحیمی");
    expect(normalizeScript("كابل")).toBe("کابل");
    expect(normalizeScript("آبان")).toBe("ابان");
  });

  it("strips diacritics and Arabic harakat", () => {
    expect(stripDiacritics("maryám")).toBe("maryam");
    expect(stripDiacritics("مَرْیَم")).toBe("مریم");
  });

  it("normalizes unicode and detects scripts", () => {
    expect(normalizeUnicode("ﬁle")).toBe("file");
    expect(detectScript("Maryam Rahimi")).toBe("latin");
    expect(detectScript("مریم رحیمی")).toBe("arabic");
    expect(detectScript("Maryam رحیمی")).toBe("mixed");
  });

  it("produces a normalized comparison form without touching raw values", () => {
    const normalized = normalizeNameTokens("  Maryam   Rahimi ");
    expect(normalized.raw).toBe("  Maryam   Rahimi ");
    expect(normalized.normalized).toBe("maryam rahimi");
    expect(normalized.tokens).toEqual(["maryam", "rahimi"]);
    expect(normalized.script).toBe("latin");
  });
});
