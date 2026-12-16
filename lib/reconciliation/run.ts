/**
 * Deterministic reconciliation entry point.
 *
 * Phase 2 stub: returns zero counts so the processing pipeline is complete end
 * to end. Phase 3 replaces this body with normalization, comparison, scoring,
 * candidate generation and evidence persistence (same module boundary).
 */

import "server-only";

import type { ReconciliationSummary } from "@/lib/pipeline/summaries";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";

export async function runReconciliation(
  admin: AdminSupabaseClient,
  caseId: string,
): Promise<ReconciliationSummary> {
  void admin;
  void caseId;
  return { candidates: 0, conflicts: 0 };
}
