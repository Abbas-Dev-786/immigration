/**
 * Append-only data access for adversarial cross-examination records.
 *
 * Reads use the request-scoped Supabase client so case-owner RLS policies are
 * enforced. Writes insert a new immutable snapshot; this module never exposes
 * update or delete operations.
 */

import "server-only";

import { AppError } from "@/lib/errors";
import type {
  CrossExaminationInsert,
  CrossExaminationRow,
  CrossExaminationStatus,
} from "@/lib/supabase/database.types";
import type { TypedSupabaseClient } from "@/lib/supabase/types";

export interface CrossExaminationRecord {
  readonly id: string;
  readonly candidateId: string;
  readonly status: CrossExaminationStatus;
  readonly advocateSummary: string;
  readonly prosecutorSummary: string;
  readonly advocateFactIds: string[];
  readonly prosecutorFactIds: string[];
  readonly reason: string | null;
  readonly generatedAt: string;
  readonly modelId: string;
  readonly promptVersion: string;
  readonly schemaVersion: string;
}

function toRecord(row: CrossExaminationRow): CrossExaminationRecord {
  return {
    id: row.id,
    candidateId: row.candidate_match_id,
    status: row.status,
    advocateSummary: row.advocate_summary,
    prosecutorSummary: row.prosecutor_summary,
    advocateFactIds: [...row.advocate_fact_ids],
    prosecutorFactIds: [...row.prosecutor_fact_ids],
    reason: row.reason,
    generatedAt: row.generated_at,
    modelId: row.model_id,
    promptVersion: row.prompt_version,
    schemaVersion: row.schema_version,
  };
}

export async function insertCrossExamination(
  client: TypedSupabaseClient,
  input: CrossExaminationInsert,
): Promise<CrossExaminationRecord> {
  const { data, error } = await client
    .from("cross_examinations")
    .insert(input)
    .select("*")
    .single();

  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not save the cross-examination.",
      cause: error ?? undefined,
    });
  }
  return toRecord(data);
}

export async function listCrossExaminationsForCandidate(
  client: TypedSupabaseClient,
  candidateId: string,
): Promise<CrossExaminationRecord[]> {
  const { data, error } = await client
    .from("cross_examinations")
    .select("*")
    .eq("candidate_match_id", candidateId)
    .order("generated_at", { ascending: true });

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load cross-examinations.",
      cause: error,
    });
  }
  return (data ?? []).map(toRecord);
}

export async function listCrossExaminationsForCase(
  client: TypedSupabaseClient,
  caseId: string,
): Promise<CrossExaminationRecord[]> {
  const { data: candidates, error: candidatesError } = await client
    .from("candidate_matches")
    .select("id")
    .eq("case_id", caseId);

  if (candidatesError) {
    throw new AppError("DB_ERROR", {
      message: "Could not load the case's candidate matches.",
      cause: candidatesError,
    });
  }

  const candidateIds = (candidates ?? []).map((candidate) => candidate.id);
  if (candidateIds.length === 0) return [];

  const { data, error } = await client
    .from("cross_examinations")
    .select("*")
    .in("candidate_match_id", candidateIds)
    .order("generated_at", { ascending: true });

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load the case's cross-examinations.",
      cause: error,
    });
  }
  return (data ?? []).map(toRecord);
}
