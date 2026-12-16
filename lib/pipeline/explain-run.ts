/**
 * Grounded explanation stage of a run (Phase 4).
 *
 * Loads candidates that do not yet have a valid explanation, builds the
 * grounded payload for each (ranking summary + deterministic group states +
 * fact excerpts + allowed/supporting/conflicting fact-ID sets), calls the
 * model with bounded concurrency and stores the validated result:
 *   - `valid`        → explanation text + cited fact IDs stored
 *   - `rejected`     → citations invalid; deterministic results remain visible
 *   - `not_generated`→ model call failed; run still completes
 */

import "server-only";

import { EXPLANATION_CONCURRENCY } from "@/lib/constants";
import { AppError } from "@/lib/errors";
import {
  explainCandidate as defaultExplainCandidate,
  type CandidateExplanationInput,
  type CandidateExplanationResult,
  type ExplanationEvidenceInput,
  type ExplanationFactRef,
} from "@/lib/inference/explain";
import { mapWithConcurrency } from "@/lib/pipeline/concurrency";
import type { ExplanationSummary } from "@/lib/pipeline/summaries";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";
import type {
  AttributeFactRow,
  ComparisonStatus,
  ExplanationStatus,
  Json,
} from "@/lib/supabase/database.types";

export interface ExplanationCandidateRow {
  readonly candidateId: string;
  readonly rankingScore: number;
  readonly reviewLabel: string | null;
  readonly conflictCount: number;
  readonly rankingBreakdown: Json;
  readonly explanationStatus: ExplanationStatus;
  readonly mentionA: CandidateExplanationInput["mentionA"];
  readonly mentionB: CandidateExplanationInput["mentionB"];
  readonly evidence: readonly ExplanationEvidenceInput[];
}

export interface ExplanationUpdatePatch {
  readonly explanation: string | null;
  readonly explanationFactIds: string[];
  readonly explanationStatus: ExplanationStatus;
}

export interface ExplanationRunDeps {
  readonly loadCandidates: (
    caseId: string,
    candidateId?: string,
  ) => Promise<readonly ExplanationCandidateRow[]>;
  readonly explainCandidate: (
    input: CandidateExplanationInput,
  ) => Promise<CandidateExplanationResult>;
  readonly updateExplanation: (candidateId: string, patch: ExplanationUpdatePatch) => Promise<void>;
}

export interface RegeneratedExplanation {
  readonly explanation: string | null;
  readonly explanationFactIds: string[];
  readonly explanationStatus: ExplanationStatus;
}

function toFactRef(fact: AttributeFactRow | undefined): ExplanationFactRef | null {
  if (fact === undefined) return null;
  return {
    id: fact.id,
    attributeType: fact.attribute_type,
    rawValue: fact.raw_value,
    sourceQuote: fact.source_quote,
    sourcePage: fact.source_page,
  };
}

function coverageFromBreakdown(breakdown: Json): number | null {
  if (typeof breakdown !== "object" || breakdown === null || Array.isArray(breakdown)) {
    return null;
  }
  const coverage = (breakdown as { coverage?: unknown }).coverage;
  return typeof coverage === "number" ? coverage : null;
}

function toExplanationInput(candidate: ExplanationCandidateRow): CandidateExplanationInput {
  return {
    candidateId: candidate.candidateId,
    mentionA: candidate.mentionA,
    mentionB: candidate.mentionB,
    ranking: {
      score: candidate.rankingScore,
      label: candidate.reviewLabel,
      coverage: coverageFromBreakdown(candidate.rankingBreakdown),
      conflicts: candidate.conflictCount,
    },
    evidence: candidate.evidence,
  };
}

async function loadExplanationCandidates(
  admin: AdminSupabaseClient,
  caseId: string,
  candidateId?: string,
): Promise<ExplanationCandidateRow[]> {
  let candidateQuery = admin
    .from("candidate_matches")
    .select(
      "id, mention_a_id, mention_b_id, ranking_score, review_label, conflict_count, ranking_breakdown, explanation_status",
    )
    .eq("case_id", caseId);

  if (candidateId !== undefined) {
    candidateQuery = candidateQuery.eq("id", candidateId);
  }

  const { data: candidates, error: candidatesError } = await candidateQuery;
  if (candidatesError) {
    throw new AppError("DB_ERROR", {
      message: "Could not load candidates for explanations.",
      cause: candidatesError,
    });
  }
  if (candidates === null || candidates.length === 0) return [];

  const candidateIds = candidates.map((candidate) => candidate.id);
  const { data: evidenceRows, error: evidenceError } = await admin
    .from("match_evidence")
    .select("*")
    .in("candidate_match_id", candidateIds)
    .order("created_at", { ascending: true });
  if (evidenceError) {
    throw new AppError("DB_ERROR", {
      message: "Could not load candidate evidence for explanations.",
      cause: evidenceError,
    });
  }

  const mentionIds = [
    ...new Set(candidates.flatMap((candidate) => [candidate.mention_a_id, candidate.mention_b_id])),
  ];
  const { data: mentions, error: mentionsError } = await admin
    .from("person_mentions")
    .select("*")
    .in("id", mentionIds);
  if (mentionsError) {
    throw new AppError("DB_ERROR", {
      message: "Could not load mentions for explanations.",
      cause: mentionsError,
    });
  }

  const documentIds = [...new Set((mentions ?? []).map((mention) => mention.document_id))];
  const { data: documents, error: documentsError } = await admin
    .from("documents")
    .select("id, filename")
    .in("id", documentIds);
  if (documentsError) {
    throw new AppError("DB_ERROR", {
      message: "Could not load document labels for explanations.",
      cause: documentsError,
    });
  }

  const factIds = [
    ...new Set(
      (evidenceRows ?? [])
        .flatMap((row) => [row.fact_a_id, row.fact_b_id])
        .filter((value): value is string => value !== null),
    ),
  ];

  let facts: AttributeFactRow[] = [];
  if (factIds.length > 0) {
    const { data: factRows, error: factsError } = await admin
      .from("attribute_facts")
      .select("*")
      .in("id", factIds);
    if (factsError) {
      throw new AppError("DB_ERROR", {
        message: "Could not load fact excerpts for explanations.",
        cause: factsError,
      });
    }
    facts = factRows ?? [];
  }

  const mentionById = new Map((mentions ?? []).map((mention) => [mention.id, mention] as const));
  const documentNameById = new Map(
    (documents ?? []).map((document) => [document.id, document.filename] as const),
  );
  const factById = new Map(facts.map((fact) => [fact.id, fact] as const));

  const evidenceByCandidate = new Map<string, ExplanationEvidenceInput[]>();
  for (const row of evidenceRows ?? []) {
    const item: ExplanationEvidenceInput = {
      attributeType: row.attribute_type,
      comparisonStatus: row.comparison_status as ComparisonStatus,
      comparisonMethod: row.comparison_method,
      details: row.details,
      factA: row.fact_a_id !== null ? toFactRef(factById.get(row.fact_a_id)) : null,
      factB: row.fact_b_id !== null ? toFactRef(factById.get(row.fact_b_id)) : null,
    };
    const existing = evidenceByCandidate.get(row.candidate_match_id);
    if (existing === undefined) {
      evidenceByCandidate.set(row.candidate_match_id, [item]);
    } else {
      existing.push(item);
    }
  }

  return candidates.map((candidate) => {
    const mentionA = mentionById.get(candidate.mention_a_id);
    const mentionB = mentionById.get(candidate.mention_b_id);
    return {
      candidateId: candidate.id,
      rankingScore: candidate.ranking_score,
      reviewLabel: candidate.review_label,
      conflictCount: candidate.conflict_count,
      rankingBreakdown: candidate.ranking_breakdown,
      explanationStatus: candidate.explanation_status,
      mentionA: {
        document: mentionA !== undefined ? (documentNameById.get(mentionA.document_id) ?? "") : "",
        role: mentionA?.role_in_document ?? null,
        displayName: mentionA?.display_name ?? null,
      },
      mentionB: {
        document: mentionB !== undefined ? (documentNameById.get(mentionB.document_id) ?? "") : "",
        role: mentionB?.role_in_document ?? null,
        displayName: mentionB?.display_name ?? null,
      },
      evidence: evidenceByCandidate.get(candidate.id) ?? [],
    };
  });
}

async function updateCandidateExplanation(
  admin: AdminSupabaseClient,
  candidateId: string,
  patch: ExplanationUpdatePatch,
): Promise<void> {
  const { error } = await admin
    .from("candidate_matches")
    .update({
      explanation: patch.explanation,
      explanation_fact_ids: patch.explanationFactIds,
      explanation_status: patch.explanationStatus,
    })
    .eq("id", candidateId);

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not store the candidate explanation.",
      cause: error,
    });
  }
}

export function createDefaultExplanationRunDeps(
  admin: AdminSupabaseClient,
): ExplanationRunDeps {
  return {
    loadCandidates: (caseId, candidateId) =>
      loadExplanationCandidates(admin, caseId, candidateId),
    explainCandidate: defaultExplainCandidate,
    updateExplanation: (candidateId, patch) =>
      updateCandidateExplanation(admin, candidateId, patch),
  };
}

export async function runExplanationsWithDeps(
  deps: ExplanationRunDeps,
  caseId: string,
): Promise<ExplanationSummary> {
  const candidates = await deps.loadCandidates(caseId);
  const targets = candidates.filter((candidate) => candidate.explanationStatus !== "valid");

  const results = await mapWithConcurrency(
    targets,
    EXPLANATION_CONCURRENCY,
    async (candidate): Promise<ExplanationStatus> => {
      const result = await deps.explainCandidate(toExplanationInput(candidate));
      await deps.updateExplanation(candidate.candidateId, {
        explanation: result.text,
        explanationFactIds: [...result.factIds],
        explanationStatus: result.status,
      });
      return result.status;
    },
  );

  const explanationsValid = results.filter(
    (entry) => entry.ok && entry.value === "valid",
  ).length;
  return { explanationsValid };
}

export async function runExplanations(
  admin: AdminSupabaseClient,
  caseId: string,
): Promise<ExplanationSummary> {
  return runExplanationsWithDeps(createDefaultExplanationRunDeps(admin), caseId);
}

/** Re-generates the grounded explanation for one candidate (owner-checked by the caller). */
export async function regenerateCandidateExplanation(
  admin: AdminSupabaseClient,
  caseId: string,
  candidateId: string,
): Promise<RegeneratedExplanation> {
  const deps = createDefaultExplanationRunDeps(admin);
  const candidates = await deps.loadCandidates(caseId, candidateId);
  const candidate = candidates[0];
  if (candidate === undefined) {
    throw new AppError("NOT_FOUND", { message: "The requested candidate was not found." });
  }

  const result = await deps.explainCandidate(toExplanationInput(candidate));
  const patch: RegeneratedExplanation = {
    explanation: result.text,
    explanationFactIds: [...result.factIds],
    explanationStatus: result.status,
  };
  await deps.updateExplanation(candidateId, patch);
  return patch;
}
