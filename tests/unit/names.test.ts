import { describe, expect, it } from "vitest";

import { compareNames, levenshtein } from "@/lib/normalization/names";

describe("levenshtein", () => {
  it("computes classic edit distances", () => {
    expect(levenshtein("kitten", "sitting")).toBe(3);
    expect(levenshtein("maryam", "mariam")).toBe(1);
    expect(levenshtein("same", "same")).toBe(0);
  });
});

describe("compareNames", () => {
  it("agrees on exact normalized token sets regardless of order", () => {
    expect(compareNames("MARYAM RAHIMI", "Maryam Rahimi")).toMatchObject({ status: "agree", method: "name_exact" });
    expect(compareNames("RAHIMI MARIAM", "Mariam Rahimi")).toMatchObject({ status: "agree", method: "name_exact" });
  });

  it("treats transliteration-table matches as possible equivalence only", () => {
    expect(compareNames("مریم رحیمی", "Maryam Rahimi")).toMatchObject({
      status: "possible_equivalent",
      method: "name_transliteration",
    });
  });

  it("recognises initial + surname abbreviations", () => {
    expect(compareNames("M RAHIMI", "Maryam Rahimi")).toMatchObject({
      status: "possible_equivalent",
      method: "name_initial_surname",
    });
    expect(compareNames("M RAHIMI", "مریم رحیمی")).toMatchObject({
      status: "possible_equivalent",
      method: "name_initial_surname",
    });
  });

  it("recognises fuzzy spelling variants", () => {
    expect(compareNames("Mariam Rahimi", "Maryam Rahimi")).toMatchObject({
      status: "possible_equivalent",
      method: "name_fuzzy_variant",
    });
    expect(compareNames("Maryam Rahimee", "Maryam Rahimi")).toMatchObject({
      status: "possible_equivalent",
      method: "name_fuzzy_variant",
    });
  });

  it("reports unrelated names as conflicts", () => {
    expect(compareNames("Ali Ahmadi", "Maryam Rahimi")).toMatchObject({
      status: "conflict",
      method: "name_no_match",
    });
  });

  it("cannot compare empty names", () => {
    expect(compareNames("", "Maryam Rahimi").status).toBe("not_comparable");
  });
});
