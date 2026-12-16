/**
 * Grounded candidate explanation (TDD §11).
 *
 * The model receives only: mention labels, the ranking summary, per-group
 * deterministic states/methods with representative fact IDs and excerpts, and
 * the allowed/supporting/conflicting fact-ID sets. Its JSON is validated and
 * every citation is checked against those sets. Model failures never throw —
 * they return `not_generated`; invalid citations return `rejected`.
 */

import "server-only";

import { validateExplanation } from "@/lib/reconciliation/explain-grounding";
import { isAppError } from "@/lib/errors";
import type { ComparisonStatus, Json } from "@/lib/supabase/database.types";

import { chatJson } from "./fireworks";
import { buildExplanationUserContent, EXPLANATION_SYSTEM_PROMPT } from "./prompts";
import { EXPLANATION_JSON_SCHEMA, EXPLANATION_SCHEMA_VERSION } from "./schemas";

export interface ExplanationFactRef {
  readonly id: string;
  readonly attributeType: string;
  readonly rawValue: string;
  readonly sourceQuote: string | null;
  readonly sourcePage: number | null;
}

export interface ExplanationEvidenceInput {
  readonly attributeType: string;
  readonly comparisonStatus: ComparisonStatus;
  readonly comparisonMethod: string;
  readonly details: Json;
  readonly factA: ExplanationFactRef | null;
  readonly factB: ExplanationFactRef | null;
}

export interface ExplanationMentionInput {
  readonly document: string;
  readonly role: string | null;
  readonly displayName: string | null;
}

export interface CandidateExplanationInput {
  readonly candidateId: string;
  readonly mentionA: ExplanationMentionInput;
  readonly mentionB: ExplanationMentionInput;
  readonly ranking: {
    readonly score: number;
    readonly label: string | null;
    readonly coverage: number | null;
    readonly conflicts: number;
  };
  readonly evidence: readonly ExplanationEvidenceInput[];
}

export interface CandidateExplanationResult {
  readonly status: "valid" | "rejected" | "not_generated";
  readonly text: string | null;
  readonly factIds: readonly string[];
  readonly reason: string | null;
}

function extractReason(details: Json): string | null {
  if (typeof details !== "object" || details === null || Array.isArray(details)) return null;
  const reason = (details as { reason?: unknown }).reason;
  return typeof reason === "string" ? reason : null;
}

export async function explainCandidate(
  input: CandidateExplanationInput,
): Promise<CandidateExplanationResult> {
  const allowedFactIds = new Set<string>();
  const supportingFactIds = new Set<string>();
  const conflictingFactIds = new Set<string>();

  for (const item of input.evidence) {
    for (const fact of [item.factA, item.factB]) {
      if (fact === null) continue;
      allowedFactIds.add(fact.id);
      if (item.comparisonStatus === "agree" || item.comparisonStatus === "possible_equivalent") {
        supportingFactIds.add(fact.id);
      }
      if (item.comparisonStatus === "conflict") {
        conflictingFactIds.add(fact.id);
      }
    }
  }

  const payload = {
    candidate_id: input.candidateId,
    mention_a: {
      document: input.mentionA.document,
      role: input.mentionA.role,
      display_name: input.mentionA.displayName,
    },
    mention_b: {
      document: input.mentionB.document,
      role: input.mentionB.role,
      display_name: input.mentionB.displayName,
    },
    ranking: {
      match_ranking_score: input.ranking.score,
      evidence_label: input.ranking.label,
      coverage: input.ranking.coverage,
      conflict_count: input.ranking.conflicts,
    },
    groups: input.evidence.map((item) => ({
      attribute_type: item.attributeType,
      state: item.comparisonStatus,
      method: item.comparisonMethod,
      fact_a: item.factA,
      fact_b: item.factB,
      reason: extractReason(item.details),
    })),
    allowed_fact_ids: [...allowedFactIds],
    supporting_fact_ids: [...supportingFactIds],
    conflicting_fact_ids: [...conflictingFactIds],
  };

  let raw: unknown;
  try {
    const result = await chatJson({
      schemaName: EXPLANATION_SCHEMA_VERSION,
      schema: EXPLANATION_JSON_SCHEMA,
      messages: [
        { role: "system", content: EXPLANATION_SYSTEM_PROMPT },
        { role: "user", content: buildExplanationUserContent(payload) },
      ],
      maxTokens: 1024,
    });
    raw = result.json;
  } catch (error) {
    const code = isAppError(error) ? error.code : "UNKNOWN";
    console.error(
      "[explanation] model call failed",
      JSON.stringify({ candidateId: input.candidateId, code }),
    );
    return { status: "not_generated", text: null, factIds: [], reason: code };
  }

  const grounding = validateExplanation(raw, {
    allowedFactIds,
    supportingFactIds,
    conflictingFactIds,
  });

  if (!grounding.valid) {
    console.error(
      "[explanation] grounding rejected",
      JSON.stringify({ candidateId: input.candidateId, reason: grounding.reason }),
    );
    return { status: "rejected", text: null, factIds: [], reason: grounding.reason };
  }

  const grounded = grounding.explanation;
  const parts: string[] = [grounded.summary, grounded.explanation];
  if (grounded.unresolvedQuestions.length > 0) {
    parts.push(`Open questions:\n${grounded.unresolvedQuestions.map((question) => `- ${question}`).join("\n")}`);
  }

  return {
    status: "valid",
    text: parts.join("\n\n"),
    factIds: [...grounded.supportingFactIds, ...grounded.conflictingFactIds],
    reason: null,
  };
}
