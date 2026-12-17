/**
 * Grounding validation for model-generated candidate explanations (TDD §11).
 *
 * Every cited fact ID must exist among the facts supplied for the candidate
 * pair; supporting IDs must come from agree / possible-equivalent groups and
 * conflicting IDs from conflict groups. Anything else rejects the explanation
 * (the UI then shows the deterministic comparison only).
 */

import { explanationResultSchema } from "@/lib/inference/schemas";

export interface ExplanationGrounding {
  readonly allowedFactIds: ReadonlySet<string>;
  readonly supportingFactIds: ReadonlySet<string>;
  readonly conflictingFactIds: ReadonlySet<string>;
}

export interface GroundedExplanation {
  readonly summary: string;
  readonly explanation: string;
  readonly supportingFactIds: readonly string[];
  readonly conflictingFactIds: readonly string[];
  readonly unresolvedQuestions: readonly string[];
}

export type ExplanationGroundingResult =
  | { readonly valid: true; readonly explanation: GroundedExplanation }
  | { readonly valid: false; readonly reason: string };

const MAX_SUMMARY_LENGTH = 600;
const MAX_EXPLANATION_LENGTH = 1200;
const MAX_UNRESOLVED_QUESTIONS = 5;
const MAX_QUESTION_LENGTH = 300;

function uniqueTrimmed(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

export function validateExplanation(
  raw: unknown,
  grounding: ExplanationGrounding,
): ExplanationGroundingResult {
  const parsed = explanationResultSchema.safeParse(raw);
  if (!parsed.success) return { valid: false, reason: "schema_invalid" };

  const data = parsed.data;
  const summary = data.summary.trim();
  const explanation = data.explanation.trim();
  if (summary.length < 1 || summary.length > MAX_SUMMARY_LENGTH) {
    return { valid: false, reason: "summary_length" };
  }
  if (explanation.length < 1 || explanation.length > MAX_EXPLANATION_LENGTH) {
    return { valid: false, reason: "explanation_length" };
  }

  const supportingFactIds = uniqueTrimmed(data.supporting_fact_ids ?? []);
  const conflictingFactIds = uniqueTrimmed(data.conflicting_fact_ids ?? []);
  const unresolvedQuestions = uniqueTrimmed(data.unresolved_questions ?? []);
  if (
    unresolvedQuestions.length > MAX_UNRESOLVED_QUESTIONS ||
    unresolvedQuestions.some((question) => question.length > MAX_QUESTION_LENGTH)
  ) {
    return { valid: false, reason: "unresolved_invalid" };
  }

  for (const factId of [...supportingFactIds, ...conflictingFactIds]) {
    if (!grounding.allowedFactIds.has(factId)) {
      return { valid: false, reason: "unknown_fact_id" };
    }
  }
  for (const factId of supportingFactIds) {
    if (!grounding.supportingFactIds.has(factId)) {
      return { valid: false, reason: "supporting_fact_out_of_group" };
    }
  }
  for (const factId of conflictingFactIds) {
    if (!grounding.conflictingFactIds.has(factId)) {
      return { valid: false, reason: "conflicting_fact_out_of_group" };
    }
  }

  return {
    valid: true,
    explanation: {
      summary,
      explanation,
      supportingFactIds,
      conflictingFactIds,
      unresolvedQuestions,
    },
  };
}
