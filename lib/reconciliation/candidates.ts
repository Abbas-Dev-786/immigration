/**
 * Candidate generation: cross-document mention pairs in canonical order
 * (`mentionAId < mentionBId`), each compared and scored into a candidate draft.
 * Pure — persistence happens in `persist.ts`.
 */

import { MAX_PAIRS_PER_CASE } from "@/lib/constants";
import type { ComparisonStatus, Json } from "@/lib/supabase/database.types";

import { ATTRIBUTE_GROUPS, type AttributeGroup } from "./config";
import { compareMentions, type ComparisonMention, type GroupResult } from "./compare";
import { computeRanking, type RankingBreakdown } from "./score";

export interface CandidateEvidenceDraft {
  readonly attributeType: AttributeGroup;
  readonly factAId: string | null;
  readonly factBId: string | null;
  readonly comparisonStatus: ComparisonStatus;
  readonly comparisonMethod: string;
  /** `{ reason, pairs: [{ factAId, factBId, status, method, detail }] }` */
  readonly details: Json;
}

export interface CandidateDraft {
  readonly mentionAId: string;
  readonly mentionBId: string;
  readonly rankingScore: number;
  readonly rankingBreakdown: RankingBreakdown;
  readonly reviewLabel: string;
  readonly conflictCount: number;
  readonly evidence: readonly CandidateEvidenceDraft[];
}

export interface MentionPair {
  readonly mentionA: ComparisonMention;
  readonly mentionB: ComparisonMention;
}

/** Converts a JSON-serialisable value into the `Json` column type. */
export function toJsonValue(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}

function toJsonRecord(value: unknown): { [key: string]: Json | undefined } {
  return JSON.parse(JSON.stringify(value)) as { [key: string]: Json | undefined };
}

/**
 * All eligible cross-document mention pairs, canonical order by mention id
 * (so `mention_a_id < mention_b_id` always holds), capped at `maxPairs`.
 */
export function generateCandidatePairs(
  mentions: readonly ComparisonMention[],
  maxPairs: number = MAX_PAIRS_PER_CASE,
): MentionPair[] {
  const sorted = [...mentions].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const pairs: MentionPair[] = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const mentionA = sorted[i];
    if (mentionA === undefined) continue;
    for (let j = i + 1; j < sorted.length; j += 1) {
      const mentionB = sorted[j];
      if (mentionB === undefined) continue;
      if (mentionA.documentId === mentionB.documentId) continue;
      if (pairs.length >= maxPairs) return pairs;
      pairs.push({ mentionA, mentionB });
    }
  }

  return pairs;
}

function toEvidenceDraft(groupResult: GroupResult): CandidateEvidenceDraft {
  const details = toJsonRecord({
    reason: groupResult.reason,
    pairs: groupResult.pairs.map((pair) => ({
      factAId: pair.factAId,
      factBId: pair.factBId,
      status: pair.status,
      method: pair.method,
      detail: pair.detail,
    })),
  });

  return {
    attributeType: groupResult.group,
    factAId: groupResult.factAId,
    factBId: groupResult.factBId,
    comparisonStatus: groupResult.state,
    comparisonMethod: groupResult.method,
    details,
  };
}

export function buildCandidateDraft(pair: MentionPair): CandidateDraft {
  const comparison = compareMentions(pair.mentionA, pair.mentionB);
  const ranking = computeRanking(comparison);
  const evidence = ATTRIBUTE_GROUPS.map((group) => toEvidenceDraft(comparison.groups[group]));

  return {
    mentionAId: pair.mentionA.id,
    mentionBId: pair.mentionB.id,
    rankingScore: ranking.score,
    rankingBreakdown: ranking.breakdown,
    reviewLabel: ranking.label,
    conflictCount: ranking.conflictCount,
    evidence,
  };
}

export function buildCandidateDrafts(
  mentions: readonly ComparisonMention[],
  maxPairs: number = MAX_PAIRS_PER_CASE,
): CandidateDraft[] {
  return generateCandidatePairs(mentions, maxPairs).map(buildCandidateDraft);
}
