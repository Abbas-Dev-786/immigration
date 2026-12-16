import { describe, expect, it } from "vitest";

import {
  toAsciiDigits,
  transliterateToken,
  transliterateTokens,
} from "@/lib/normalization/transliteration";

describe("transliteration table", () => {
  it("transliterates curated Persian/Dari vocabulary", () => {
    expect(transliterateToken("مریم")).toBe("maryam");
    expect(transliterateToken("رحیمی")).toBe("rahimi");
    expect(transliterateToken("کابل")).toBe("kabul");
    expect(transliterateToken("هرات")).toBe("herat");
    expect(transliterateToken("احمد")).toBe("ahmad");
    expect(transliterateToken("فاطمه")).toBe("fatima");
    expect(transliterateToken("فروردین")).toBe("farvardin");
  });

  it("returns null for unknown tokens", () => {
    expect(transliterateToken("maryam")).toBeNull();
    expect(transliterateToken("unknown")).toBeNull();
  });

  it("reports whether any token changed", () => {
    expect(transliterateTokens(["مریم", "رحیمی"])).toEqual({
      tokens: ["maryam", "rahimi"],
      changed: true,
    });
    expect(transliterateTokens(["maryam", "rahimi"])).toEqual({
      tokens: ["maryam", "rahimi"],
      changed: false,
    });
  });

  it("converts Persian and Arabic-Indic digits to ASCII", () => {
    expect(toAsciiDigits("۱ فروردین ۱۳۶۹")).toBe("1 فروردین 1369");
    expect(toAsciiDigits("٢١/٠٣/١٩٩٠")).toBe("21/03/1990");
  });
});
