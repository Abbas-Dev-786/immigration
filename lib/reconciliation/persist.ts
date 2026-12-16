/**
 * Reconciliation persistence boundary.
 *
 * The production implementation wraps the Supabase admin client; tests inject
 * an in-memory implementation to verify upsert semantics, evidence replacement,
 * review-status preservation and explanation invalidation.
 */

import "server-only";

import { AppError } from "@/lib/errors";
import type { ReconciliationSummary } from "@/lib/pipeline/summaries";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";
import type {
  CandidateMatchUpdate,
  Json,
  MatchEvidenceInsert,
  ReviewStatus,
} from "@/lib/supabase/database.types";

import type { CandidateDraft } from "./candidates";

export interface ExistingCandidateSummary {
  readonly id: string;
  readonly mentionAId: string;
  readonly mentionBId: string;
  readonly reviewStatus: ReviewStatus;
  readonly explanationStatus: string;
  readonly explanationFactIds: readonly string[];
}

export interface CandidateUpsertValues {
  readonly caseId: string;
  readonly mentionAId: string;
  readonly mentionBId: string;
  readonly rankingScore: number;
  readonly rankingBreakdown: Json;
  readonly reviewLabel: string;
  readonly conflictCount: number;
}

export interface ReconciliationStore {
  listExistingCandidates(caseId: string): Promise<ExistingCandidateSummary[]>;
  insertCandidate(values: CandidateUpsertValues): Promise<{ readonly id: string }>;
  updateCandidate(candidateId: string, patch: CandidateMatchUpdate): Promise<void>;
  deleteCandidate(candidateId: string): Promise<void>;
  replaceEvidence(candidateId: string, rows: readonly MatchEvidenceInsert[]): Promise<void>;
}

export function createSupabaseReconciliationStore(admin: AdminSupabaseClient): ReconciliationStore {
  return {
    async listExistingCandidates(caseId: string): Promise<ExistingCandidateSummary[]> {
      const { data, error } = await admin
        .from("candidate_matches")
        .select("id, mention_a_id, mention_b_id, review_status, explanation_status, explanation_fact_ids")
        .eq("case_id", caseId);

      if (error) {
        throw new AppError("DB_ERROR", {
          message: "Could not load existing candidates.",
          cause: error,
        });
      }

      return (data ?? []).map((row) => ({
        id: row.id,
        mentionAId: row.mention_a_id,
        mentionBId: row.mention_b_id,
        reviewStatus: row.review_status,
        explanationStatus: row.explanation_status,
        explanationFactIds: row.explanation_fact_ids,
      }));
    },

    async insertCandidate(values: CandidateUpsertValues): Promise<{ readonly id: string }> {
      const { data, error } = await admin
        .from("candidate_matches")
        .insert({
          case_id: values.caseId,
          mention_a_id: values.mentionAId,
          mention_b_id: values.mentionBId,
          ranking_score: values.rankingScore,
          ranking_breakdown: values.rankingBreakdown,
          review_label: values.reviewLabel,
          conflict_count: values.conflictCount,
          review_status: "needs_review",
        })
        .select("id")
        .single();

      if (error || data === null) {
        throw new AppError("DB_ERROR", {
          message: "Could not create a candidate match.",
          cause: error ?? undefined,
        });
      }
      return { id: data.id };
    },

    async updateCandidate(candidateId: string, patch: CandidateMatchUpdate): Promise<void> {
      const { error } = await admin
        .from("candidate_matches")
        .update(patch)
        .eq("id", candidateId);

      if (error) {
        throw new AppError("DB_ERROR", {
          message: "Could not update a candidate match.",
          cause: error,
        });
      }
    },

    async deleteCandidate(candidateId: string): Promise<void> {
      const { error } = await admin.from("candidate_matches").delete().eq("id", candidateId);
      if (error) {
        throw new AppError("DB_ERROR", {
          message: "Could not remove a stale candidate match.",
          cause: error,
        });
      }
    },

    async replaceEvidence(candidateId: string, rows: readonly MatchEvidenceInsert[]): Promise<void> {
      const { error: deleteError } = await admin
        .from("match_evidence")
        .delete()
        .eq("candidate_match_id", candidateId);

      if (deleteError) {
        throw new AppError("DB_ERROR", {
          message: "Could not replace candidate evidence.",
          cause: deleteError,
        });
      }

      if (rows.length === 0) return;

      const { error: insertError } = await admin
        .from("match_evidence")
        .insert(rows.map((row) => ({ ...row })));

      if (insertError) {
        throw new AppError("DB_ERROR", {
          message: "Could not store candidate evidence.",
          cause: insertError,
        });
      }
    },
  };
}

function pairKey(mentionAId: string, mentionBId: string): string {
  return `${mentionAId}|${mentionBId}`;
}

function allowedFactIds(draft: CandidateDraft): Set<string> {
  const ids = new Set<string>();
  for (const evidence of draft.evidence) {
    if (evidence.factAId !== null) ids.add(evidence.factAId);
    if (evidence.factBId !== null) ids.add(evidence.factBId);
  }
  return ids;
}

/**
 * Upserts candidates for a case:
 *   - existing `review_status` is preserved across re-runs,
 *   - evidence rows are replaced (never duplicated),
 *   - a stored explanation is kept only when every cited fact ID still belongs
 *     to the candidate pair; otherwise it is reset to `not_generated`,
 *   - candidates whose mention pair no longer exists are deleted.
 */
export async function persistReconciliation(
  store: ReconciliationStore,
  params: { readonly caseId: string; readonly drafts: readonly CandidateDraft[] },
): Promise<ReconciliationSummary> {
  const existing = await store.listExistingCandidates(params.caseId);
  const existingByPair = new Map(
    existing.map((candidate) => [pairKey(candidate.mentionAId, candidate.mentionBId), candidate] as const),
  );
  const seenCandidateIds = new Set<string>();
  let conflicts = 0;

  for (const draft of params.drafts) {
    if (draft.conflictCount > 0) conflicts += 1;

    const existingCandidate = existingByPair.get(pairKey(draft.mentionAId, draft.mentionBId));
    let candidateId: string;

    if (existingCandidate !== undefined) {
      candidateId = existingCandidate.id;
      const allowed = allowedFactIds(draft);
      const keepExplanation =
        existingCandidate.explanationStatus === "valid" &&
        existingCandidate.explanationFactIds.length > 0 &&
        existingCandidate.explanationFactIds.every((factId) => allowed.has(factId));

      const patch: CandidateMatchUpdate = {
        ranking_score: draft.rankingScore,
        ranking_breakdown: draft.rankingBreakdown,
        review_label: draft.reviewLabel,
        conflict_count: draft.conflictCount,
      };

      if (!keepExplanation && existingCandidate.explanationStatus !== "not_generated") {
        patch.explanation = null;
        patch.explanation_fact_ids = [];
        patch.explanation_status = "not_generated";
      }

      await store.updateCandidate(candidateId, patch);
    } else {
      const inserted = await store.insertCandidate({
        caseId: params.caseId,
        mentionAId: draft.mentionAId,
        mentionBId: draft.mentionBId,
        rankingScore: draft.rankingScore,
        rankingBreakdown: draft.rankingBreakdown,
        reviewLabel: draft.reviewLabel,
        conflictCount: draft.conflictCount,
      });
      candidateId = inserted.id;
    }

    seenCandidateIds.add(candidateId);

    const evidenceRows: MatchEvidenceInsert[] = draft.evidence.map((evidence) => ({
      candidate_match_id: candidateId,
      attribute_type: evidence.attributeType,
      fact_a_id: evidence.factAId,
      fact_b_id: evidence.factBId,
      comparison_status: evidence.comparisonStatus,
      comparison_method: evidence.comparisonMethod,
      details: evidence.details,
    }));

    await store.replaceEvidence(candidateId, evidenceRows);
  }

  for (const candidate of existing) {
    if (!seenCandidateIds.has(candidate.id)) {
      await store.deleteCandidate(candidate.id);
    }
  }

  return { candidates: params.drafts.length, conflicts };
}
