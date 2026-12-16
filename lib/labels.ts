/**
 * Human-readable labels for comparison states, review labels and actions.
 *
 * Copy rules (PRD §13 / Contracts §13): "Match ranking score", "AI-generated
 * summary", "provisional hypothesis"; never "confidence", "probability" or
 * "verified identity".
 */

import type { ComparisonStatus, ReviewAction, ReviewStatus } from "@/lib/supabase/database.types";

export const ATTRIBUTE_GROUP_LABELS: Readonly<Record<string, string>> = {
  name: "Name",
  dob: "Date of birth",
  document_id: "Document identifier",
  place: "Place",
  relationship: "Relationship",
};

export const COMPARISON_STATE_LABELS: Readonly<Record<ComparisonStatus, string>> = {
  agree: "Agrees",
  possible_equivalent: "Possible equivalent",
  conflict: "Conflict",
  missing: "Missing",
  not_comparable: "Not comparable",
};

export const REVIEW_LABEL_TITLES: Readonly<Record<string, string>> = {
  high_support_needs_review: "High support — needs review",
  mixed_evidence_needs_review: "Mixed evidence — needs review",
  insufficient_evidence: "Insufficient evidence",
  conflicting_evidence: "Conflicting evidence",
};

export const REVIEW_STATUS_LABELS: Readonly<Record<ReviewStatus, string>> = {
  needs_review: "Needs review",
  accepted_by_reviewer: "Accepted by reviewer",
  rejected_by_reviewer: "Rejected by reviewer",
  deferred: "Deferred",
};

export const REVIEW_ACTION_LABELS: Readonly<Record<ReviewAction, string>> = {
  accepted: "Accepted",
  rejected: "Rejected",
  deferred: "Deferred",
  reopened: "Reopened",
};

export function getAttributeGroupLabel(group: string): string {
  return ATTRIBUTE_GROUP_LABELS[group] ?? group;
}

export function getComparisonStateLabel(state: ComparisonStatus): string {
  return COMPARISON_STATE_LABELS[state] ?? state;
}

export function getReviewLabelTitle(label: string | null): string {
  if (label === null) return "Not ranked";
  return REVIEW_LABEL_TITLES[label] ?? label;
}

export function getReviewStatusLabel(status: ReviewStatus): string {
  return REVIEW_STATUS_LABELS[status] ?? status;
}

export function getReviewActionLabel(action: string): string {
  return REVIEW_ACTION_LABELS[action as ReviewAction] ?? action;
}

/** Turns a machine method name into readable text, e.g. `name_transliteration` → "name transliteration". */
export function formatComparisonMethod(method: string): string {
  return method.replace(/_/g, " ");
}

/** Short label for a fixture document filename, e.g. "D1-passport-extract.pdf" → "D1". */
export function shortDocumentLabel(filename: string): string {
  const match = /^(D\d+)/.exec(filename);
  return match?.[1] ?? filename;
}
