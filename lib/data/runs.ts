/**
 * Processing-run data access.
 */

import "server-only";

import { AppError } from "@/lib/errors";
import type { TypedSupabaseClient } from "@/lib/supabase/types";
import type { ProcessingRunRow } from "@/lib/supabase/database.types";

export async function getLatestRun(
  supabase: TypedSupabaseClient,
  caseId: string,
): Promise<ProcessingRunRow | null> {
  const { data, error } = await supabase
    .from("processing_runs")
    .select("*")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new AppError("DB_ERROR", { message: "Could not load processing runs.", cause: error });
  }
  return data ?? null;
}

export async function listRuns(
  supabase: TypedSupabaseClient,
  caseId: string,
): Promise<ProcessingRunRow[]> {
  const { data, error } = await supabase
    .from("processing_runs")
    .select("*")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new AppError("DB_ERROR", { message: "Could not load processing runs.", cause: error });
  }
  return data ?? [];
}
