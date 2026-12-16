/**
 * Ranking configuration v1 (Contracts §5 / TDD §10.4).
 *
 * The score is a transparent prioritisation score for manual review — it is
 * NOT a calibrated probability and must never be presented as identity confidence.
 * Bump `version` whenever weights, partial credit or thresholds change.
 */

import { RANKING_VERSION } from "@/lib/constants";
import type { ComparisonStatus } from "@/lib/supabase/database.types";

export type AttributeGroup = "name" | "dob" | "document_id" | "place" | "relationship";

export const ATTRIBUTE_GROUPS: readonly AttributeGroup[] = [
  "name",
  "dob",
  "document_id",
  "place",
  "relationship",
];

export type ReviewLabel =
  | "high_support_needs_review"
  | "mixed_evidence_needs_review"
  | "insufficient_evidence"
  | "conflicting_evidence";

export interface RankingThresholds {
  readonly highMinScore: number;
  readonly highMinCoverage: number;
  readonly mixedMinScore: number;
  readonly minAvailableGroups: number;
  readonly minCoverage: number;
}

export interface RankingConfig {
  readonly version: string;
  readonly weights: Readonly<Record<AttributeGroup, number>>;
  readonly partialCredit: number;
  readonly thresholds: RankingThresholds;
}

export const RANKING_CONFIG_V1: RankingConfig = {
  version: RANKING_VERSION,
  weights: { name: 35, dob: 30, document_id: 20, place: 10, relationship: 5 },
  partialCredit: 0.6,
  thresholds: {
    highMinScore: 70,
    highMinCoverage: 0.5,
    mixedMinScore: 40,
    minAvailableGroups: 2,
    minCoverage: 0.35,
  },
};

/** States that count toward `availableWeight` (the attribute is comparable). */
export function isAvailableComparisonState(state: ComparisonStatus): boolean {
  return state === "agree" || state === "possible_equivalent" || state === "conflict";
}
