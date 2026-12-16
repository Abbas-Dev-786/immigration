/**
 * Candidate match data access (counts used by the case summary; the full
 * candidate/evidence queries arrive in Phase 4).
 */

import "server-only";

import { AppError } from "@/lib/errors";
import type { TypedSupabaseClient } from "@/lib/supabase/types";

export async function countCandidates(
  supabase: TypedSupabaseClient,
  caseId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("candidate_matches")
    .select("id", { count: "exact", head: true })
    .eq("case_id", caseId);

  if (error) {
    throw new AppError("DB_ERROR", { message: "Could not count candidates.", cause: error });
  }
  return count ?? 0;
}
