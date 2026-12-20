import { describe, expect, it } from "vitest"

import { evaluateQaFindings } from "@/lib/qa/eval"

describe("evaluateQaFindings", () => {
  it("computes precision, recall, and F1 against expected finding keys", () => {
    const actual = [
      { ruleId: "dob_conflict", documentId: "doc-a" },
      { ruleId: "dob_conflict", documentId: "doc-a" },
      { ruleId: "name_mismatch", documentId: "doc-a" },
      { ruleId: "signature_missing", documentId: "doc-b" },
    ]
    const expected = [
      { ruleId: "dob_conflict", documentId: "doc-a" },
      { ruleId: "name_mismatch", documentId: "doc-a" },
    ]

    const result = evaluateQaFindings(actual, expected)

    expect(result).toMatchObject({
      expected: 2,
      actual: 4,
      truePositives: 2,
      falsePositives: 2,
      falseNegatives: 0,
      precision: 0.5,
      recall: 1,
    })
    expect(result.f1).toBeCloseTo(0.6667, 3)
  })
})
