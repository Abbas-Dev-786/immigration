import { describe, expect, it } from "vitest";

import type {
  CandidateExplanationInput,
  CandidateExplanationResult,
  ExplanationEvidenceInput,
} from "@/lib/inference/explain";
import {
  runExplanationsWithDeps,
  type ExplanationCandidateRow,
  type ExplanationRunDeps,
  type ExplanationUpdatePatch,
} from "@/lib/pipeline/explain-run";

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

const EVIDENCE: readonly ExplanationEvidenceInput[] = [
  {
    attributeType: "name",
    comparisonStatus: "possible_equivalent",
    comparisonMethod: "name_transliteration",
    details: { reason: "Tokens match after transliteration table v1" },
    factA: { id: "a-name", attributeType: "name", rawValue: "MARYAM RAHIMI", sourceQuote: "Given names: MARYAM", sourcePage: 1 },
    factB: { id: "b-name", attributeType: "name", rawValue: "مریم رحیمی", sourceQuote: "نام: مریم رحیمی", sourcePage: 1 },
  },
  {
    attributeType: "dob",
    comparisonStatus: "agree",
    comparisonMethod: "date_calendar_converted",
    details: { reason: "Dates agree after calendar conversion" },
    factA: { id: "a-dob", attributeType: "dob", rawValue: "21 MAR 1990", sourceQuote: "Date of birth: 21 MAR 1990", sourcePage: 1 },
    factB: { id: "b-dob", attributeType: "dob", rawValue: "۱ فروردین ۱۳۶۹", sourceQuote: "تاریخ تولد: ۱ فروردین ۱۳۶۹", sourcePage: 1 },
  },
];

function makeCandidate(
  index: number,
  overrides: Partial<ExplanationCandidateRow> = {},
): ExplanationCandidateRow {
  return {
    candidateId: `candidate-${String(index)}`,
    rankingScore: 81.3,
    reviewLabel: "high_support_needs_review",
    conflictCount: 0,
    rankingBreakdown: { coverage: 0.75 },
    explanationStatus: "not_generated",
    mentionA: { document: "D1-passport-extract.pdf", role: "passport holder", displayName: "MARYAM RAHIMI" },
    mentionB: { document: "D2-birth-certificate.pdf", role: "subject", displayName: "مریم رحیمی" },
    evidence: EVIDENCE,
    ...overrides,
  };
}

const VALID_RESULT: CandidateExplanationResult = {
  status: "valid",
  text: "Names may be equivalent after transliteration.\n\nDates agree after calendar conversion.",
  factIds: ["a-name", "b-name", "a-dob", "b-dob"],
  reason: null,
};

interface RecordedUpdate {
  readonly candidateId: string;
  readonly patch: ExplanationUpdatePatch;
}

function makeDeps(
  candidates: readonly ExplanationCandidateRow[],
  explain: (input: CandidateExplanationInput) => Promise<CandidateExplanationResult>,
  updates: RecordedUpdate[],
): ExplanationRunDeps {
  return {
    loadCandidates: async () => candidates,
    explainCandidate: explain,
    updateExplanation: async (candidateId, patch) => {
      updates.push({ candidateId, patch });
    },
  };
}

describe("runExplanationsWithDeps", () => {
  it("explains only candidates without a valid explanation and stores valid results", async () => {
    const updates: RecordedUpdate[] = [];
    const seenInputs: CandidateExplanationInput[] = [];
    const candidates = [
      makeCandidate(1),
      makeCandidate(2, { explanationStatus: "valid" }),
      makeCandidate(3, { explanationStatus: "rejected" }),
    ];

    const summary = await runExplanationsWithDeps(
      makeDeps(
        candidates,
        async (input) => {
          seenInputs.push(input);
          return VALID_RESULT;
        },
        updates,
      ),
      "case-1",
    );

    expect(summary.explanationsValid).toBe(2);
    expect(seenInputs.map((input) => input.candidateId).sort()).toEqual(["candidate-1", "candidate-3"]);
    expect(updates).toHaveLength(2);
    expect(updates[0]?.patch).toEqual({
      explanation: VALID_RESULT.text,
      explanationFactIds: VALID_RESULT.factIds,
      explanationStatus: "valid",
    });

    // Input mapping: ranking coverage is read from the breakdown jsonb.
    expect(seenInputs[0]?.ranking).toEqual({
      score: 81.3,
      label: "high_support_needs_review",
      coverage: 0.75,
      conflicts: 0,
    });
    expect(seenInputs[0]?.evidence).toHaveLength(2);
  });

  it("stores rejected and not_generated results without aborting other candidates", async () => {
    const updates: RecordedUpdate[] = [];
    const candidates = [makeCandidate(1), makeCandidate(2), makeCandidate(3)];

    const summary = await runExplanationsWithDeps(
      makeDeps(
        candidates,
        async (input) => {
          if (input.candidateId === "candidate-1") {
            return { status: "rejected", text: null, factIds: [], reason: "unknown_fact_id" };
          }
          if (input.candidateId === "candidate-2") {
            return { status: "not_generated", text: null, factIds: [], reason: "MODEL_TIMEOUT" };
          }
          return VALID_RESULT;
        },
        updates,
      ),
      "case-1",
    );

    expect(summary.explanationsValid).toBe(1);
    expect(updates).toHaveLength(3);
    expect(updates.find((u) => u.candidateId === "candidate-1")?.patch).toEqual({
      explanation: null,
      explanationFactIds: [],
      explanationStatus: "rejected",
    });
    expect(updates.find((u) => u.candidateId === "candidate-2")?.patch.explanationStatus).toBe(
      "not_generated",
    );
    expect(updates.find((u) => u.candidateId === "candidate-3")?.patch.explanationStatus).toBe(
      "valid",
    );
  });

  it("bounds explanation concurrency to EXPLANATION_CONCURRENCY (3)", async () => {
    const updates: RecordedUpdate[] = [];
    const candidates = Array.from({ length: 6 }, (_, index) => makeCandidate(index + 1));
    let inFlight = 0;
    let maxInFlight = 0;

    await runExplanationsWithDeps(
      makeDeps(
        candidates,
        async () => {
          inFlight += 1;
          maxInFlight = Math.max(maxInFlight, inFlight);
          await delay(8);
          inFlight -= 1;
          return VALID_RESULT;
        },
        updates,
      ),
      "case-1",
    );

    expect(maxInFlight).toBe(3);
    expect(updates).toHaveLength(6);
  });

  it("returns zero when there are no candidates", async () => {
    const summary = await runExplanationsWithDeps(makeDeps([], async () => VALID_RESULT, []), "case-1");
    expect(summary.explanationsValid).toBe(0);
  });
});
