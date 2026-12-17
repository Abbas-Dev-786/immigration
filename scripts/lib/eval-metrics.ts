/**
 * Pure metric computation for the Phase 5 evaluation (`scripts/eval.ts`) and
 * its unit tests. Compares live extraction + reconciliation output against the
 * human-authored `fixtures/answer-key.json`.
 */

import type { ValidatedExtraction, ValidatedFact } from "@/lib/inference/schemas";
import { compareDates, parseDate } from "@/lib/normalization/dates";
import { normalizeIdentifier } from "@/lib/normalization/identifiers";
import { compareNames } from "@/lib/normalization/names";
import { normalizePlaceTokens } from "@/lib/normalization/places";
import { normalizeRelationshipRole } from "@/lib/normalization/relationships";
import { arraysEqual, normalizeNameTokens } from "@/lib/normalization/text";
import { transliterateTokens } from "@/lib/normalization/transliteration";
import type { CandidateDraft } from "@/lib/reconciliation/candidates";
import { ATTRIBUTE_GROUPS, type AttributeGroup } from "@/lib/reconciliation/config";
import type { ComparisonFact, ComparisonMention } from "@/lib/reconciliation/compare";
import type { ComparisonStatus } from "@/lib/supabase/database.types";

// ---------------------------------------------------------------------------
// Answer key shape (subset used by the metrics)
// ---------------------------------------------------------------------------

export interface ExpectedFact {
  readonly attribute_type: string;
  readonly raw_value: string;
  readonly source_page?: number;
  readonly calendar_system?: string;
  readonly identifier_type?: string;
  readonly relationship_role?: string;
  readonly relationship_person?: string;
}

export interface AnswerKeyDocument {
  readonly id: string;
  readonly expected_facts: readonly ExpectedFact[];
  readonly expected_absent?: readonly { readonly attribute_type: string; readonly reason: string }[];
}

export interface AnswerKey {
  readonly documents: readonly AnswerKeyDocument[];
  readonly expected_attribute_states: Readonly<
    Record<string, Readonly<Record<AttributeGroup, ComparisonStatus>>>
  >;
  readonly expected_review_labels_v1: Readonly<Record<string, string>>;
  readonly expected_links: {
    readonly same_person: readonly (readonly [string, string])[];
    readonly unresolved: readonly (readonly [string, string])[];
    readonly different_person: readonly (readonly [string, string])[];
  };
}

// ---------------------------------------------------------------------------
// In-memory comparison mentions from validated extractions
// ---------------------------------------------------------------------------

export function buildComparisonMentionsFromExtractions(
  extractionsByDocumentId: ReadonlyMap<string, ValidatedExtraction>,
): ComparisonMention[] {
  const mentions: ComparisonMention[] = [];

  for (const [documentId, extraction] of extractionsByDocumentId) {
    const mention = extraction.mentions[0];
    const facts: ComparisonFact[] = (mention?.facts ?? []).map((fact, index) => ({
      id: `${documentId}:${String(index + 1)}`,
      attributeType: fact.attributeType,
      rawValue: fact.rawValue,
      calendarSystem: fact.calendarSystem,
      identifierType: fact.identifierType,
      relationshipRole: fact.relationshipRole,
      relationshipPerson: fact.relationshipPerson,
      sourcePage: fact.sourcePage,
      sourceQuote: fact.sourceQuote,
      sourceLocatorStatus: fact.sourceLocatorStatus,
    }));

    mentions.push({
      id: documentId,
      documentId: `doc-${documentId}`,
      mentionKey: mention?.mentionKey ?? "none",
      facts,
    });
  }

  return mentions;
}

// ---------------------------------------------------------------------------
// Extraction metrics
// ---------------------------------------------------------------------------

export interface TypeMetric {
  readonly expected: number;
  readonly extracted: number;
  readonly matched: number;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
}

export interface ExtractionMetrics {
  readonly byType: Readonly<Record<string, TypeMetric>>;
  readonly provenanceValidRate: number;
  readonly unexpectedFactCount: number;
  readonly unexpectedFacts: readonly {
    readonly documentId: string;
    readonly attributeType: string;
    readonly count: number;
  }[];
  readonly documentsMissing: readonly string[];
}

const EVALUATED_ATTRIBUTE_TYPES = [
  "name",
  "alias",
  "dob",
  "document_id",
  "place",
  "relationship",
] as const;

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function normalizedLatinTokens(value: string): string[] {
  const base = normalizeNameTokens(value).tokens;
  const transliterated = transliterateTokens(base);
  return [...transliterated.tokens].sort();
}

/** Lenient comparison used to match an expected answer-key fact against an extracted fact. */
export function factMatchesExpected(expected: ExpectedFact, fact: ValidatedFact): boolean {
  if (fact.attributeType !== expected.attribute_type) return false;

  switch (expected.attribute_type) {
    case "name":
    case "alias":
      return arraysEqual(normalizedLatinTokens(expected.raw_value), normalizedLatinTokens(fact.rawValue));
    case "place": {
      const expectedTokens = normalizePlaceTokens(expected.raw_value).tokens;
      const actualTokens = normalizePlaceTokens(fact.rawValue).tokens;
      return expectedTokens.length > 0 && arraysEqual(expectedTokens, actualTokens);
    }
    case "dob": {
      const expectedDate = parseDate(expected.raw_value, expected.calendar_system ?? null);
      const actualDate = parseDate(fact.rawValue, fact.calendarSystem);
      return compareDates(expectedDate, actualDate).status === "agree";
    }
    case "document_id": {
      if (
        expected.identifier_type !== undefined &&
        fact.identifierType !== null &&
        fact.identifierType !== expected.identifier_type
      ) {
        return false;
      }
      return normalizeIdentifier(expected.raw_value) === normalizeIdentifier(fact.rawValue);
    }
    case "relationship": {
      if (
        expected.relationship_role !== undefined &&
        normalizeRelationshipRole(fact.relationshipRole) !==
          normalizeRelationshipRole(expected.relationship_role)
      ) {
        return false;
      }
      const personComparison = compareNames(
        expected.relationship_person ?? "",
        fact.relationshipPerson ?? "",
      );
      return personComparison.status === "agree" || personComparison.status === "possible_equivalent";
    }
    default:
      return (
        normalizeNameTokens(expected.raw_value).normalized ===
        normalizeNameTokens(fact.rawValue).normalized
      );
  }
}

export function computeExtractionMetrics(
  extractionsByDocumentId: ReadonlyMap<string, ValidatedExtractionLookup>,
  answerKey: AnswerKey,
): ExtractionMetrics {
  const perType = new Map<string, { expected: number; extracted: number; matched: number }>();
  for (const type of EVALUATED_ATTRIBUTE_TYPES) {
    perType.set(type, { expected: 0, extracted: 0, matched: 0 });
  }

  let totalFacts = 0;
  let evidenceGradeFacts = 0;
  const unexpectedFacts: Array<{ documentId: string; attributeType: string; count: number }> = [];
  const documentsMissing: string[] = [];

  for (const document of answerKey.documents) {
    const extraction = extractionsByDocumentId.get(document.id);
    if (extraction === undefined) {
      documentsMissing.push(document.id);
      continue;
    }

    const facts = extraction.mentions.flatMap((mention) => [...mention.facts]);
    totalFacts += facts.length;
    evidenceGradeFacts += facts.filter((fact) => fact.evidenceGrade).length;

    for (const fact of facts) {
      const bucket = perType.get(fact.attributeType);
      if (bucket !== undefined) bucket.extracted += 1;
    }

    const usedIndexes = new Set<number>();
    for (const expected of document.expected_facts) {
      const bucket = perType.get(expected.attribute_type);
      if (bucket !== undefined) bucket.expected += 1;

      const matchIndex = facts.findIndex(
        (fact, index) => !usedIndexes.has(index) && factMatchesExpected(expected, fact),
      );
      if (matchIndex >= 0) {
        usedIndexes.add(matchIndex);
        if (bucket !== undefined) bucket.matched += 1;
      }
    }

    for (const absent of document.expected_absent ?? []) {
      const count = facts.filter((fact) => fact.attributeType === absent.attribute_type).length;
      unexpectedFacts.push({ documentId: document.id, attributeType: absent.attribute_type, count });
    }
  }

  const byType: Record<string, TypeMetric> = {};
  for (const type of EVALUATED_ATTRIBUTE_TYPES) {
    const bucket = perType.get(type) ?? { expected: 0, extracted: 0, matched: 0 };
    const precision =
      bucket.extracted > 0 ? bucket.matched / bucket.extracted : bucket.expected === 0 ? 1 : 0;
    const recall = bucket.expected > 0 ? bucket.matched / bucket.expected : 1;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    byType[type] = {
      expected: bucket.expected,
      extracted: bucket.extracted,
      matched: bucket.matched,
      precision: round3(precision),
      recall: round3(recall),
      f1: round3(f1),
    };
  }

  return {
    byType,
    provenanceValidRate: totalFacts > 0 ? round3(evidenceGradeFacts / totalFacts) : 1,
    unexpectedFactCount: unexpectedFacts.reduce((sum, item) => sum + item.count, 0),
    unexpectedFacts,
    documentsMissing,
  };
}

/** Structural subset of `ValidatedExtraction` used by the metrics (keeps tests simple). */
export interface ValidatedExtractionLookup {
  readonly mentions: readonly {
    readonly facts: readonly ValidatedFact[];
  }[];
}

// ---------------------------------------------------------------------------
// Reconciliation metrics
// ---------------------------------------------------------------------------

export interface ReconciliationMetrics {
  readonly stateAccuracy: { readonly matched: number; readonly total: number; readonly rate: number };
  readonly labelAccuracy: {
    readonly matched: number;
    readonly total: number;
    readonly rate: number;
    readonly mismatches: readonly { readonly pair: string; readonly expected: string; readonly actual: string }[];
  };
  readonly samePersonRecall: {
    readonly matched: number;
    readonly total: number;
    readonly rate: number;
    readonly misses: readonly string[];
  };
  readonly lookalikeFalsePositiveRate: {
    readonly falsePositives: number;
    readonly total: number;
    readonly rate: number;
  };
  readonly conflictDetection: {
    readonly matched: number;
    readonly total: number;
    readonly rate: number;
    readonly misses: readonly string[];
  };
  readonly unresolvedHandling: {
    readonly conflictBearingFlagged: number;
    readonly conflictBearingTotal: number;
    readonly autoAccepted: number;
    readonly passed: boolean;
  };
}

function canonicalPair(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

const SUPPORT_LABELS: ReadonlySet<string> = new Set([
  "high_support_needs_review",
  "mixed_evidence_needs_review",
]);

export function computeReconciliationMetrics(
  drafts: readonly CandidateDraft[],
  answerKey: AnswerKey,
): ReconciliationMetrics {
  const draftByPair = new Map<string, CandidateDraft>(
    drafts.map((draft) => [`${draft.mentionAId}|${draft.mentionBId}`, draft] as const),
  );

  // Attribute-state accuracy (28 pairs × 5 groups).
  let stateMatched = 0;
  let stateTotal = 0;
  for (const [pairKey, expectedStates] of Object.entries(answerKey.expected_attribute_states)) {
    const draft = draftByPair.get(pairKey);
    for (const group of ATTRIBUTE_GROUPS) {
      stateTotal += 1;
      if (draft !== undefined && draft.rankingBreakdown.groups[group].state === expectedStates[group]) {
        stateMatched += 1;
      }
    }
  }

  // Review-label accuracy (28 pairs).
  let labelMatched = 0;
  let labelTotal = 0;
  const mismatches: Array<{ pair: string; expected: string; actual: string }> = [];
  for (const [pairKey, expectedLabel] of Object.entries(answerKey.expected_review_labels_v1)) {
    if (pairKey === "note") continue;
    labelTotal += 1;
    const actual = draftByPair.get(pairKey)?.reviewLabel ?? "missing";
    if (actual === expectedLabel) {
      labelMatched += 1;
    } else {
      mismatches.push({ pair: pairKey, expected: expectedLabel, actual });
    }
  }

  // Same-person recall (ground-truth same-person pairs carrying a support label).
  let sameMatched = 0;
  const sameMisses: string[] = [];
  for (const [a, b] of answerKey.expected_links.same_person) {
    const pairKey = canonicalPair(a, b);
    const label = draftByPair.get(pairKey)?.reviewLabel ?? "missing";
    if (SUPPORT_LABELS.has(label)) sameMatched += 1;
    else sameMisses.push(pairKey);
  }

  // Lookalike false-positive rate (different-person pairs labelled high/mixed support).
  let falsePositives = 0;
  for (const [a, b] of answerKey.expected_links.different_person) {
    const label = draftByPair.get(canonicalPair(a, b))?.reviewLabel ?? "missing";
    if (SUPPORT_LABELS.has(label)) falsePositives += 1;
  }

  // Conflict detection: pairs with ≥1 expected conflict group that are flagged conflicting_evidence.
  const expectedConflictPairs = Object.entries(answerKey.expected_attribute_states)
    .filter(([, states]) => ATTRIBUTE_GROUPS.some((group) => states[group] === "conflict"))
    .map(([pairKey]) => pairKey);
  const conflictMisses = expectedConflictPairs.filter(
    (pairKey) => draftByPair.get(pairKey)?.reviewLabel !== "conflicting_evidence",
  );

  // Unresolved handling: conflict-bearing D8 pairs must be flagged conflicting;
  // the engine never auto-accepts (drafts carry labels only — review status is
  // set exclusively by a human action).
  const conflictBearingUnresolved = answerKey.expected_links.unresolved
    .map(([a, b]) => canonicalPair(a, b))
    .filter((pairKey) => {
      const states = answerKey.expected_attribute_states[pairKey];
      return states !== undefined && ATTRIBUTE_GROUPS.some((group) => states[group] === "conflict");
    });
  const conflictBearingFlagged = conflictBearingUnresolved.filter(
    (pairKey) => draftByPair.get(pairKey)?.reviewLabel === "conflicting_evidence",
  ).length;
  const autoAccepted = 0;

  return {
    stateAccuracy: {
      matched: stateMatched,
      total: stateTotal,
      rate: stateTotal > 0 ? round3(stateMatched / stateTotal) : 0,
    },
    labelAccuracy: {
      matched: labelMatched,
      total: labelTotal,
      rate: labelTotal > 0 ? round3(labelMatched / labelTotal) : 0,
      mismatches,
    },
    samePersonRecall: {
      matched: sameMatched,
      total: answerKey.expected_links.same_person.length,
      rate:
        answerKey.expected_links.same_person.length > 0
          ? round3(sameMatched / answerKey.expected_links.same_person.length)
          : 0,
      misses: sameMisses,
    },
    lookalikeFalsePositiveRate: {
      falsePositives,
      total: answerKey.expected_links.different_person.length,
      rate:
        answerKey.expected_links.different_person.length > 0
          ? round3(falsePositives / answerKey.expected_links.different_person.length)
          : 0,
    },
    conflictDetection: {
      matched: expectedConflictPairs.length - conflictMisses.length,
      total: expectedConflictPairs.length,
      rate:
        expectedConflictPairs.length > 0
          ? round3((expectedConflictPairs.length - conflictMisses.length) / expectedConflictPairs.length)
          : 0,
      misses: conflictMisses,
    },
    unresolvedHandling: {
      conflictBearingFlagged,
      conflictBearingTotal: conflictBearingUnresolved.length,
      autoAccepted,
      passed: conflictBearingFlagged === conflictBearingUnresolved.length && autoAccepted === 0,
    },
  };
}
