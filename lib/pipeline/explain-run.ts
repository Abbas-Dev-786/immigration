/**
 * Grounded explanation stage of a run.
 *
 * Phase 2 stub: returns zero so the processing pipeline is complete end to end.
 * Phase 4 replaces this body with bounded explanation calls + citation
 * validation (same module boundary).
 */

import "server-only";

import type { ExplanationSummary } from "@/lib/pipeline/summaries";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";

export async function runExplanations(
  admin: AdminSupabaseClient,
  caseId: string,
): Promise<ExplanationSummary> {
  void admin;
  void caseId;
  return { explanationsValid: 0 };
}
