/**
 * Grounding validation for adversarial candidate cross-examinations.
 *
 * The advocate may cite only deterministic supporting facts, while the
 * prosecutor may cite only conflicting, missing, or not-comparable facts.
 * A citation outside its role's evidence set is rejected so the deterministic
 * comparison remains the sole authoritative result.
 */

import { z } from "zod";

export interface CrossExaminationGrounding {
  readonly advocateFactIds: ReadonlySet<string>;
  readonly prosecutorFactIds: ReadonlySet<string>;
}

export interface GroundedCrossExamination {
  readonly advocateSummary: string;
  readonly prosecutorSummary: string;
  readonly advocateFactIds: readonly string[];
  readonly prosecutorFactIds: readonly string[];
}

export type CrossExaminationGroundingResult =
  | { readonly valid: true; readonly crossExamination: GroundedCrossExamination }
  | { readonly valid: false; readonly reason: string };

const MAX_ADVOCATE_SUMMARY_LENGTH = 600;
const MAX_PROSECUTOR_SUMMARY_LENGTH = 600;

const crossExaminationResultSchema = z
  .object({
    advocate_summary: z.string(),
    prosecutor_summary: z.string(),
    advocate_fact_ids: z.array(z.string()),
    prosecutor_fact_ids: z.array(z.string()),
  })
  .strict();

type CitationFailure =
  | { readonly valid: true; readonly factIds: readonly string[] }
  | { readonly valid: false; readonly reason: string };

function validateCitations(
  values: readonly string[],
  roleFactIds: ReadonlySet<string>,
  otherRoleFactIds: ReadonlySet<string>,
  role: "advocate" | "prosecutor",
): CitationFailure {
  if (values.length === 0) {
    return { valid: false, reason: `${role}_citations_empty` };
  }

  const factIds: string[] = [];
  const seen = new Set<string>();

  for (const value of values) {
    const factId = value.trim();
    if (!roleFactIds.has(factId)) {
      return {
        valid: false,
        reason: otherRoleFactIds.has(factId)
          ? `${role}_fact_out_of_group`
          : `${role}_unknown_fact_id`,
      };
    }
    if (seen.has(factId)) {
      return { valid: false, reason: `${role}_duplicate_fact_id` };
    }

    seen.add(factId);
    factIds.push(factId);
  }

  return { valid: true, factIds };
}

export function validateCrossExamination(
  raw: unknown,
  grounding: CrossExaminationGrounding,
): CrossExaminationGroundingResult {
  const parsed = crossExaminationResultSchema.safeParse(raw);
  if (!parsed.success) return { valid: false, reason: "schema_invalid" };

  const data = parsed.data;
  const advocateSummary = data.advocate_summary.trim();
  const prosecutorSummary = data.prosecutor_summary.trim();
  if (
    advocateSummary.length < 1 ||
    advocateSummary.length > MAX_ADVOCATE_SUMMARY_LENGTH
  ) {
    return { valid: false, reason: "advocate_summary_length" };
  }
  if (
    prosecutorSummary.length < 1 ||
    prosecutorSummary.length > MAX_PROSECUTOR_SUMMARY_LENGTH
  ) {
    return { valid: false, reason: "prosecutor_summary_length" };
  }

  const advocateCitations = validateCitations(
    data.advocate_fact_ids,
    grounding.advocateFactIds,
    grounding.prosecutorFactIds,
    "advocate",
  );
  if (!advocateCitations.valid) {
    return { valid: false, reason: advocateCitations.reason };
  }

  const prosecutorCitations = validateCitations(
    data.prosecutor_fact_ids,
    grounding.prosecutorFactIds,
    grounding.advocateFactIds,
    "prosecutor",
  );
  if (!prosecutorCitations.valid) {
    return { valid: false, reason: prosecutorCitations.reason };
  }

  return {
    valid: true,
    crossExamination: {
      advocateSummary,
      prosecutorSummary,
      advocateFactIds: advocateCitations.factIds,
      prosecutorFactIds: prosecutorCitations.factIds,
    },
  };
}
