import { describe, expect, it } from "vitest";

import { validateCrossExamination } from "@/lib/reconciliation/cross-examination-grounding";

const grounding = {
  advocateFactIds: new Set(["f1"]),
  prosecutorFactIds: new Set(["f2"]),
};

function validRaw() {
  return {
    advocate_summary: "supports match",
    prosecutor_summary: "challenges match",
    advocate_fact_ids: ["f1"],
    prosecutor_fact_ids: ["f2"],
  };
}

describe("validateCrossExamination", () => {
  it("accepts a valid advocate and prosecutor result", () => {
    const result = validateCrossExamination(validRaw(), grounding);

    expect(result.valid).toBe(true);
  });

  it("rejects an advocate that cites a prosecutor fact", () => {
    const result = validateCrossExamination(
      {
        ...validRaw(),
        advocate_fact_ids: ["f2"],
      },
      grounding,
    );

    expect(result).toEqual({
      valid: false,
      reason: "advocate_fact_out_of_group",
    });
  });

  it("rejects a prosecutor that cites an advocate fact", () => {
    const result = validateCrossExamination(
      {
        ...validRaw(),
        prosecutor_fact_ids: ["f1"],
      },
      grounding,
    );

    expect(result).toEqual({
      valid: false,
      reason: "prosecutor_fact_out_of_group",
    });
  });

  it("rejects empty citation lists", () => {
    expect(validateCrossExamination({ ...validRaw(), advocate_fact_ids: [] }, grounding)).toEqual({
      valid: false,
      reason: "advocate_citations_empty",
    });
    expect(validateCrossExamination({ ...validRaw(), prosecutor_fact_ids: [] }, grounding)).toEqual({
      valid: false,
      reason: "prosecutor_citations_empty",
    });
  });

  it("rejects structurally invalid payloads", () => {
    expect(validateCrossExamination({ summary: "only a summary" }, grounding)).toEqual({
      valid: false,
      reason: "schema_invalid",
    });
    expect(validateCrossExamination(null, grounding)).toEqual({
      valid: false,
      reason: "schema_invalid",
    });
  });

  it("rejects empty summaries", () => {
    expect(validateCrossExamination({ ...validRaw(), advocate_summary: "   " }, grounding)).toEqual({
      valid: false,
      reason: "advocate_summary_length",
    });
    expect(
      validateCrossExamination({ ...validRaw(), prosecutor_summary: "" }, grounding),
    ).toEqual({
      valid: false,
      reason: "prosecutor_summary_length",
    });
  });

  it("rejects overly long summaries", () => {
    expect(
      validateCrossExamination({ ...validRaw(), advocate_summary: "x".repeat(601) }, grounding),
    ).toEqual({
      valid: false,
      reason: "advocate_summary_length",
    });
    expect(
      validateCrossExamination({ ...validRaw(), prosecutor_summary: "x".repeat(601) }, grounding),
    ).toEqual({
      valid: false,
      reason: "prosecutor_summary_length",
    });
  });

  it("rejects unknown fact IDs", () => {
    expect(validateCrossExamination({ ...validRaw(), advocate_fact_ids: ["f3"] }, grounding)).toEqual({
      valid: false,
      reason: "advocate_unknown_fact_id",
    });
    expect(validateCrossExamination({ ...validRaw(), prosecutor_fact_ids: ["f3"] }, grounding)).toEqual({
      valid: false,
      reason: "prosecutor_unknown_fact_id",
    });
  });

  it("rejects duplicate fact IDs", () => {
    expect(
      validateCrossExamination({ ...validRaw(), advocate_fact_ids: ["f1", "f1"] }, grounding),
    ).toEqual({
      valid: false,
      reason: "advocate_duplicate_fact_id",
    });
    expect(
      validateCrossExamination({ ...validRaw(), prosecutor_fact_ids: ["f2", "f2"] }, grounding),
    ).toEqual({
      valid: false,
      reason: "prosecutor_duplicate_fact_id",
    });
  });

  it("returns normalized grounded summaries and citations for valid output", () => {
    const result = validateCrossExamination(
      {
        advocate_summary: "  supports match  ",
        prosecutor_summary: "  challenges match  ",
        advocate_fact_ids: [" f1 "],
        prosecutor_fact_ids: [" f2 "],
      },
      grounding,
    );

    expect(result).toEqual({
      valid: true,
      crossExamination: {
        advocateSummary: "supports match",
        prosecutorSummary: "challenges match",
        advocateFactIds: ["f1"],
        prosecutorFactIds: ["f2"],
      },
    });
  });
});
