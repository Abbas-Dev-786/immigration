import { describe, expect, it } from "vitest";

import { validateExplanation } from "@/lib/reconciliation/explain-grounding";

const GROUNDING = {
  allowedFactIds: new Set(["f-name-a", "f-name-b", "f-dob-a", "f-dob-b", "f-place-a"]),
  supportingFactIds: new Set(["f-name-a", "f-name-b"]),
  conflictingFactIds: new Set(["f-dob-a", "f-dob-b"]),
};

function validRaw() {
  return {
    summary: "The names may be equivalent after normalization, but the dates conflict.",
    supporting_fact_ids: ["f-name-a", "f-name-b"],
    conflicting_fact_ids: ["f-dob-a", "f-dob-b"],
    unresolved_questions: ["Which date of birth is correct?"],
    explanation: "The name facts agree under transliteration; the date facts disagree by one year.",
  };
}

describe("validateExplanation", () => {
  it("accepts a grounded explanation and trims/deduplicates citations", () => {
    const raw = { ...validRaw(), supporting_fact_ids: [" f-name-a ", "f-name-a", "f-name-b"] };
    const result = validateExplanation(raw, GROUNDING);

    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.explanation.supportingFactIds).toEqual(["f-name-a", "f-name-b"]);
    expect(result.explanation.conflictingFactIds).toEqual(["f-dob-a", "f-dob-b"]);
    expect(result.explanation.unresolvedQuestions).toEqual(["Which date of birth is correct?"]);
  });

  it("rejects an explanation that cites an unknown fact ID", () => {
    const raw = { ...validRaw(), supporting_fact_ids: ["f-name-a", "f-invented"] };
    expect(validateExplanation(raw, GROUNDING)).toEqual({ valid: false, reason: "unknown_fact_id" });
  });

  it("rejects a supporting citation drawn from a conflict group", () => {
    const raw = { ...validRaw(), supporting_fact_ids: ["f-name-a", "f-dob-a"] };
    expect(validateExplanation(raw, GROUNDING)).toEqual({
      valid: false,
      reason: "supporting_fact_out_of_group",
    });
  });

  it("rejects a conflicting citation drawn from an agreeing group", () => {
    const raw = { ...validRaw(), conflicting_fact_ids: ["f-name-a"] };
    expect(validateExplanation(raw, GROUNDING)).toEqual({
      valid: false,
      reason: "conflicting_fact_out_of_group",
    });
  });

  it("rejects structurally invalid payloads", () => {
    expect(validateExplanation({ summary: "only a summary" }, GROUNDING)).toEqual({
      valid: false,
      reason: "schema_invalid",
    });
  });

  it("rejects over-length summary or explanation text", () => {
    expect(validateExplanation({ ...validRaw(), summary: "x".repeat(401) }, GROUNDING)).toEqual({
      valid: false,
      reason: "summary_length",
    });
    expect(
      validateExplanation({ ...validRaw(), explanation: "x".repeat(1201) }, GROUNDING),
    ).toEqual({ valid: false, reason: "explanation_length" });
  });

  it("rejects too many or over-long unresolved questions", () => {
    const raw = { ...validRaw(), unresolved_questions: Array.from({ length: 6 }, (_, i) => `Q${i}?`) };
    expect(validateExplanation(raw, GROUNDING)).toEqual({
      valid: false,
      reason: "unresolved_invalid",
    });
  });
});
