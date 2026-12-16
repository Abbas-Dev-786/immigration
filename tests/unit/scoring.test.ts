import { describe, expect, it } from "vitest";

import { ATTRIBUTE_GROUPS, RANKING_CONFIG_V1, type AttributeGroup } from "@/lib/reconciliation/config";
import type { GroupResult, MentionComparison } from "@/lib/reconciliation/compare";
import { chooseReviewLabel, computeRanking } from "@/lib/reconciliation/score";
import type { ComparisonStatus } from "@/lib/supabase/database.types";

function makeComparison(states: Partial<Record<AttributeGroup, ComparisonStatus>>): MentionComparison {
  const groups = {} as Record<AttributeGroup, GroupResult>;
  let conflictCount = 0;
  let availableGroups = 0;

  for (const group of ATTRIBUTE_GROUPS) {
    const state = states[group] ?? "missing";
    groups[group] = {
      group,
      state,
      method: state === "missing" ? "no_facts" : `${group}_test_method`,
      reason: "test",
      factAId: null,
      factBId: null,
      pairs: [],
    };
    if (state === "conflict") conflictCount += 1;
    if (state === "agree" || state === "possible_equivalent" || state === "conflict") {
      availableGroups += 1;
    }
  }

  return { mentionAId: "a", mentionBId: "b", groups, conflictCount, availableGroups };
}

describe("computeRanking", () => {
  it("uses the documented v1 weights and partial credit", () => {
    expect(RANKING_CONFIG_V1.weights).toEqual({
      name: 35,
      dob: 30,
      document_id: 20,
      place: 10,
      relationship: 5,
    });
    expect(RANKING_CONFIG_V1.partialCredit).toBe(0.6);

    const ranking = computeRanking(makeComparison({ name: "possible_equivalent" }));
    expect(ranking.breakdown.groups.name.earned).toBe(21);
    expect(ranking.breakdown.configVersion).toBe("ranking_v1");
  });

  it("renormalizes across available weights", () => {
    // name possible (21) + dob agree (30) + place agree (10) over 75 available → 81.3
    const ranking = computeRanking(
      makeComparison({ name: "possible_equivalent", dob: "agree", place: "agree" }),
    );
    expect(ranking.availableWeight).toBe(75);
    expect(ranking.score).toBe(81.3);
    expect(ranking.coverage).toBe(0.75);
    expect(ranking.label).toBe("high_support_needs_review");
  });

  it("never treats a name-only match as strong evidence", () => {
    const ranking = computeRanking(makeComparison({ name: "agree" }));
    expect(ranking.availableGroups).toBe(1);
    expect(ranking.label).toBe("insufficient_evidence");
  });

  it("labels low-coverage evidence as mixed even at a perfect score", () => {
    // name agree + place agree = 45 available (coverage 0.45 < 0.5) → mixed
    const ranking = computeRanking(makeComparison({ name: "agree", place: "agree" }));
    expect(ranking.score).toBe(100);
    expect(ranking.label).toBe("mixed_evidence_needs_review");
  });

  it("always surfaces conflicts regardless of score", () => {
    const ranking = computeRanking(
      makeComparison({ name: "agree", dob: "agree", place: "conflict" }),
    );
    expect(ranking.conflictCount).toBe(1);
    expect(ranking.label).toBe("conflicting_evidence");
  });

  it("reports insufficient evidence when nothing is comparable", () => {
    const ranking = computeRanking(makeComparison({}));
    expect(ranking.score).toBe(0);
    expect(ranking.availableGroups).toBe(0);
    expect(ranking.label).toBe("insufficient_evidence");
  });
});

describe("chooseReviewLabel thresholds", () => {
  it("applies the documented boundary rules", () => {
    expect(chooseReviewLabel({ score: 70, coverage: 0.5, availableGroups: 2, conflictCount: 0 })).toBe("high_support_needs_review");
    expect(chooseReviewLabel({ score: 69.9, coverage: 0.5, availableGroups: 2, conflictCount: 0 })).toBe("mixed_evidence_needs_review");
    expect(chooseReviewLabel({ score: 40, coverage: 0.5, availableGroups: 2, conflictCount: 0 })).toBe("mixed_evidence_needs_review");
    expect(chooseReviewLabel({ score: 39.9, coverage: 0.5, availableGroups: 2, conflictCount: 0 })).toBe("insufficient_evidence");
    expect(chooseReviewLabel({ score: 100, coverage: 0.35, availableGroups: 2, conflictCount: 0 })).toBe("mixed_evidence_needs_review");
    expect(chooseReviewLabel({ score: 100, coverage: 0.34, availableGroups: 2, conflictCount: 0 })).toBe("insufficient_evidence");
    expect(chooseReviewLabel({ score: 100, coverage: 1, availableGroups: 1, conflictCount: 0 })).toBe("insufficient_evidence");
    expect(chooseReviewLabel({ score: 100, coverage: 1, availableGroups: 5, conflictCount: 1 })).toBe("conflicting_evidence");
  });
});
