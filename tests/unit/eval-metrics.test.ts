import { describe, expect, it } from "vitest";

import answerKeyRaw from "../../fixtures/answer-key.json";
import {
  buildComparisonMentionsFromExtractions,
  computeExtractionMetrics,
  computeReconciliationMetrics,
  type AnswerKey,
} from "../../scripts/lib/eval-metrics";
import type { ValidatedExtraction, ValidatedFact } from "@/lib/inference/schemas";
import { buildCandidateDrafts } from "@/lib/reconciliation/candidates";
import type { ComparisonMention } from "@/lib/reconciliation/compare";
import type { AttributeType } from "@/lib/supabase/database.types";
import liveSnapshotRaw from "../fixtures/extraction-snapshot-live.json";
import snapshotRaw from "../fixtures/extraction-snapshot.json";

interface SnapshotFact {
  readonly attributeType: AttributeType;
  readonly rawValue: string;
  readonly sourcePage: number | null;
  readonly sourceQuote: string | null;
  readonly sourceLocatorStatus: "verified" | "approximate" | "unavailable";
  readonly calendarSystem?: string | null;
  readonly identifierType?: string | null;
  readonly relationshipRole?: string | null;
  readonly relationshipPerson?: string | null;
}

interface SnapshotMention {
  readonly id: string;
  readonly documentId: string;
  readonly mentionKey: string;
  readonly facts: readonly SnapshotFact[];
}

interface SnapshotFile {
  readonly mentions: readonly SnapshotMention[];
}

const answerKey = answerKeyRaw as unknown as AnswerKey;
const answerKeySnapshot = snapshotRaw as unknown as SnapshotFile;
const liveSnapshot = liveSnapshotRaw as unknown as SnapshotFile;

function toExtractionMap(snapshot: SnapshotFile): Map<string, ValidatedExtraction> {
  const map = new Map<string, ValidatedExtraction>();
  for (const mention of snapshot.mentions) {
    const facts: ValidatedFact[] = mention.facts.map((fact) => ({
      attributeType: fact.attributeType,
      rawValue: fact.rawValue,
      sourcePage: fact.sourcePage,
      sourceQuote: fact.sourceQuote,
      sourceLocatorStatus: fact.sourceLocatorStatus,
      ambiguityStatus: "none",
      calendarSystem: fact.calendarSystem ?? null,
      identifierType: fact.identifierType ?? null,
      relationshipRole: fact.relationshipRole ?? null,
      relationshipPerson: fact.relationshipPerson ?? null,
      evidenceGrade:
        fact.sourceLocatorStatus !== "unavailable" &&
        fact.sourceQuote !== null &&
        fact.sourcePage !== null,
    }));
    map.set(mention.id, {
      documentId: mention.id,
      modelId: "snapshot",
      mentions: [
        {
          mentionKey: mention.mentionKey,
          roleInDocument: null,
          displayName: null,
          extractionStatus: "complete",
          facts,
        },
      ],
    });
  }
  return map;
}

function draftsFor(snapshot: SnapshotFile) {
  const mentions = snapshot.mentions.map(
    (mention): ComparisonMention => ({
      id: mention.id,
      documentId: mention.documentId,
      mentionKey: mention.mentionKey,
      facts: mention.facts.map((fact, index) => ({
        id: `${mention.id}:${String(index + 1)}`,
        attributeType: fact.attributeType,
        rawValue: fact.rawValue,
        calendarSystem: fact.calendarSystem ?? null,
        identifierType: fact.identifierType ?? null,
        relationshipRole: fact.relationshipRole ?? null,
        relationshipPerson: fact.relationshipPerson ?? null,
        sourcePage: fact.sourcePage,
        sourceQuote: fact.sourceQuote,
        sourceLocatorStatus: fact.sourceLocatorStatus,
      })),
    }),
  );
  return buildCandidateDrafts(mentions);
}

describe("buildComparisonMentionsFromExtractions", () => {
  it("maps validated extractions to comparison mentions with deterministic fact ids", () => {
    const mentions = buildComparisonMentionsFromExtractions(toExtractionMap(answerKeySnapshot));
    expect(mentions).toHaveLength(8);
    const d1 = mentions.find((mention) => mention.id === "D1");
    expect(d1?.documentId).toBe("doc-D1");
    expect(d1?.facts.map((fact) => fact.id)).toEqual(["D1:1", "D1:2", "D1:3", "D1:4"]);
  });
});

describe("computeReconciliationMetrics", () => {
  const expectedMetrics = {
    stateAccuracy: { matched: 140, total: 140, rate: 1 },
    labelAccuracy: { matched: 28, total: 28, rate: 1, mismatches: [] },
    samePersonRecall: { matched: 14, total: 15, rate: 0.933, misses: ["D4|D6"] },
    lookalikeFalsePositiveRate: { falsePositives: 0, total: 7, rate: 0 },
    conflictDetection: { matched: 10, total: 10, rate: 1, misses: [] },
    unresolvedHandling: { conflictBearingFlagged: 3, conflictBearingTotal: 3, autoAccepted: 0, passed: true },
  };

  it("matches the answer key on the answer-key snapshot", () => {
    const metrics = computeReconciliationMetrics(draftsFor(answerKeySnapshot), answerKey);
    expect(metrics).toEqual(expectedMetrics);
  });

  it("matches the answer key on the live-variance snapshot", () => {
    const metrics = computeReconciliationMetrics(draftsFor(liveSnapshot), answerKey);
    expect(metrics).toEqual(expectedMetrics);
  });

  it("reports label mismatches when a draft is missing", () => {
    const drafts = draftsFor(answerKeySnapshot).filter((draft) => draft.mentionAId !== "D1" || draft.mentionBId !== "D2");
    const metrics = computeReconciliationMetrics(drafts, answerKey);
    expect(metrics.labelAccuracy.matched).toBe(27);
    expect(metrics.labelAccuracy.mismatches).toEqual([
      { pair: "D1|D2", expected: "high_support_needs_review", actual: "missing" },
    ]);
  });
});

describe("computeExtractionMetrics", () => {
  it("scores the answer-key snapshot as perfect extraction", () => {
    const metrics = computeExtractionMetrics(toExtractionMap(answerKeySnapshot), answerKey);

    expect(metrics.byType.name).toEqual({ expected: 8, extracted: 8, matched: 8, precision: 1, recall: 1, f1: 1 });
    expect(metrics.byType.alias).toEqual({ expected: 2, extracted: 2, matched: 2, precision: 1, recall: 1, f1: 1 });
    expect(metrics.byType.dob).toEqual({ expected: 7, extracted: 7, matched: 7, precision: 1, recall: 1, f1: 1 });
    expect(metrics.byType.document_id).toEqual({ expected: 5, extracted: 5, matched: 5, precision: 1, recall: 1, f1: 1 });
    expect(metrics.byType.place).toEqual({ expected: 7, extracted: 7, matched: 7, precision: 1, recall: 1, f1: 1 });
    expect(metrics.byType.relationship).toEqual({ expected: 5, extracted: 5, matched: 5, precision: 1, recall: 1, f1: 1 });
    expect(metrics.provenanceValidRate).toBe(1);
    expect(metrics.unexpectedFactCount).toBe(0);
    expect(metrics.documentsMissing).toEqual([]);
  });

  it("scores the live-variance snapshot: full recall, place precision 7/9 (address + country facts)", () => {
    const metrics = computeExtractionMetrics(toExtractionMap(liveSnapshot), answerKey);

    expect(metrics.byType.name).toMatchObject({ matched: 8, precision: 1, recall: 1 });
    expect(metrics.byType.alias).toMatchObject({ matched: 2, precision: 1, recall: 1 });
    expect(metrics.byType.dob).toMatchObject({ matched: 7, precision: 1, recall: 1 });
    expect(metrics.byType.document_id).toMatchObject({ matched: 5, precision: 1, recall: 1 });
    expect(metrics.byType.relationship).toMatchObject({ matched: 5, precision: 1, recall: 1 });
    expect(metrics.byType.place).toEqual({
      expected: 7,
      extracted: 9,
      matched: 7,
      precision: 0.778,
      recall: 1,
      f1: 0.875,
    });
    expect(metrics.provenanceValidRate).toBe(1);
    expect(metrics.unexpectedFactCount).toBe(0);
  });

  it("flags missing documents and facts extracted where none should exist", () => {
    const extractions = toExtractionMap(answerKeySnapshot);
    const d6 = extractions.get("D6");
    expect(d6).toBeDefined();
    extractions.set("D6", {
      documentId: "D6",
      modelId: "snapshot",
      mentions: [
        {
          mentionKey: "p1",
          roleInDocument: null,
          displayName: null,
          extractionStatus: "complete",
          facts: [
            {
              attributeType: "dob",
              rawValue: "21 MAR 1990",
              sourcePage: 1,
              sourceQuote: "invented",
              sourceLocatorStatus: "verified",
              ambiguityStatus: "none",
              calendarSystem: "gregorian",
              identifierType: null,
              relationshipRole: null,
              relationshipPerson: null,
              evidenceGrade: true,
            },
          ],
        },
      ],
    });
    extractions.delete("D8");

    const metrics = computeExtractionMetrics(extractions, answerKey);
    expect(metrics.documentsMissing).toEqual(["D8"]);
    expect(metrics.unexpectedFacts).toEqual([{ documentId: "D6", attributeType: "dob", count: 1 }]);
    expect(metrics.unexpectedFactCount).toBe(1);
  });
});
