/**
 * Transparent ranking score v1 (Contracts §5).
 *
 *   availableWeight = Σ weight for groups in {agree, possible_equivalent, conflict}
 *   earned          = agree → weight · possible_equivalent → weight × partialCredit · conflict → 0
 *   score           = round(earned / availableWeight × 100, 1)   (0 when nothing is comparable)
 *   coverage        = availableWeight / Σ weights
 *
 * Labels (first match wins):
 *   1. conflictCount > 0                                   → conflicting_evidence
 *   2. availableGroups < 2 or coverage < 0.35              → insufficient_evidence
 *   3. score ≥ 70 and coverage ≥ 0.5                       → high_support_needs_review
 *   4. score ≥ 40                                          → mixed_evidence_needs_review
 *   5. otherwise                                           → insufficient_evidence
 */

import type { ComparisonStatus } from "@/lib/supabase/database.types";

import {
  ATTRIBUTE_GROUPS,
  RANKING_CONFIG_V1,
  isAvailableComparisonState,
  type AttributeGroup,
  type RankingConfig,
  type ReviewLabel,
} from "./config";
import type { MentionComparison } from "./compare";

export type GroupScore = {
  readonly state: ComparisonStatus;
  readonly weight: number;
  readonly earned: number;
  readonly method: string;
  readonly factAId: string | null;
  readonly factBId: string | null;
};

export type RankingBreakdown = {
  readonly configVersion: string;
  readonly score: number;
  readonly coverage: number;
  readonly availableWeight: number;
  readonly availableGroups: number;
  readonly conflictCount: number;
  readonly groups: Readonly<Record<AttributeGroup, GroupScore>>;
};

export interface RankingResult {
  readonly score: number;
  readonly coverage: number;
  readonly availableWeight: number;
  readonly availableGroups: number;
  readonly conflictCount: number;
  readonly label: ReviewLabel;
  readonly breakdown: RankingBreakdown;
}

export interface LabelInput {
  readonly score: number;
  readonly coverage: number;
  readonly availableGroups: number;
  readonly conflictCount: number;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function earnedForState(
  state: ComparisonStatus,
  weight: number,
  partialCredit: number,
): number {
  if (state === "agree") return weight;
  if (state === "possible_equivalent") return weight * partialCredit;
  return 0;
}

export function chooseReviewLabel(input: LabelInput, config: RankingConfig = RANKING_CONFIG_V1): ReviewLabel {
  if (input.conflictCount > 0) return "conflicting_evidence";

  const thresholds = config.thresholds;
  if (input.availableGroups < thresholds.minAvailableGroups || input.coverage < thresholds.minCoverage) {
    return "insufficient_evidence";
  }
  if (input.score >= thresholds.highMinScore && input.coverage >= thresholds.highMinCoverage) {
    return "high_support_needs_review";
  }
  if (input.score >= thresholds.mixedMinScore) {
    return "mixed_evidence_needs_review";
  }
  return "insufficient_evidence";
}

export function computeRanking(
  comparison: MentionComparison,
  config: RankingConfig = RANKING_CONFIG_V1,
): RankingResult {
  let availableWeight = 0;
  let earned = 0;
  let availableGroups = 0;
  let totalWeight = 0;

  const groupScores: Partial<Record<AttributeGroup, GroupScore>> = {};

  for (const group of ATTRIBUTE_GROUPS) {
    const result = comparison.groups[group];
    const weight = config.weights[group];
    totalWeight += weight;

    const available = isAvailableComparisonState(result.state);
    const groupEarned = available ? earnedForState(result.state, weight, config.partialCredit) : 0;
    if (available) {
      availableWeight += weight;
      earned += groupEarned;
      availableGroups += 1;
    }

    groupScores[group] = {
      state: result.state,
      weight,
      earned: groupEarned,
      method: result.method,
      factAId: result.factAId,
      factBId: result.factBId,
    };
  }

  const groups = groupScores as Record<AttributeGroup, GroupScore>;
  const coverage = totalWeight > 0 ? roundTo(availableWeight / totalWeight, 3) : 0;
  const score = availableWeight > 0 ? roundTo((earned / availableWeight) * 100, 1) : 0;
  const conflictCount = comparison.conflictCount;

  const label = chooseReviewLabel({ score, coverage, availableGroups, conflictCount }, config);

  return {
    score,
    coverage,
    availableWeight,
    availableGroups,
    conflictCount,
    label,
    breakdown: {
      configVersion: config.version,
      score,
      coverage,
      availableWeight,
      availableGroups,
      conflictCount,
      groups,
    },
  };
}
