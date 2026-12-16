import { describe, expect, it } from "vitest";

import { comparePlaces, normalizePlaceTokens } from "@/lib/normalization/places";

describe("places", () => {
  it("normalizes tokens, transliterates and drops country tokens", () => {
    expect(normalizePlaceTokens("Kabul, Afghanistan").tokens).toEqual(["kabul"]);
    expect(normalizePlaceTokens("کابل").tokens).toEqual(["kabul"]);
  });

  it("agrees on exact place names", () => {
    expect(comparePlaces("Kabul, Afghanistan", "Kabul")).toMatchObject({
      status: "agree",
      method: "place_exact",
    });
  });

  it("agrees via the transliteration table", () => {
    expect(comparePlaces("KABUL", "کابل")).toMatchObject({
      status: "agree",
      method: "place_transliteration",
    });
  });

  it("reports different places as conflicts", () => {
    expect(comparePlaces("KABUL", "HERAT")).toMatchObject({
      status: "conflict",
      method: "place_no_match",
    });
    expect(comparePlaces("کابل", "HERAT").status).toBe("conflict");
  });

  it("cannot compare empty place strings", () => {
    expect(comparePlaces("", "Kabul").status).toBe("not_comparable");
  });
});
