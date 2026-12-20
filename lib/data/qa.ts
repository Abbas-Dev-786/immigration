import "server-only"

import { AppError } from "@/lib/errors"
import type { TypedSupabaseClient } from "@/lib/supabase/types"
import type {
  QaFindingInsert,
  QaFindingRow,
  QaFindingUpdate,
} from "@/lib/supabase/database.types"

export async function listQaFindings(
  supabase: TypedSupabaseClient,
  caseId: string
): Promise<QaFindingRow[]> {
  const { data, error } = await supabase
    .from("qa_findings")
    .select("*")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false })

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load QA findings.",
      cause: error,
    })
  }
  return data ?? []
}

export async function getQaFindingById(
  supabase: TypedSupabaseClient,
  caseId: string,
  findingId: string
): Promise<QaFindingRow | null> {
  const { data, error } = await supabase
    .from("qa_findings")
    .select("*")
    .eq("case_id", caseId)
    .eq("id", findingId)
    .maybeSingle()

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load the QA finding.",
      cause: error,
    })
  }
  return data ?? null
}

export async function insertQaFinding(
  admin: TypedSupabaseClient,
  input: QaFindingInsert
): Promise<QaFindingRow> {
  const { data, error } = await admin
    .from("qa_findings")
    .insert(input)
    .select("*")
    .single()
  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not save the QA finding.",
      cause: error ?? undefined,
    })
  }
  return data
}

export async function updateQaFinding(
  admin: TypedSupabaseClient,
  findingId: string,
  patch: QaFindingUpdate
): Promise<QaFindingRow> {
  const { data, error } = await admin
    .from("qa_findings")
    .update(patch)
    .eq("id", findingId)
    .select("*")
    .single()
  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not update the QA finding.",
      cause: error ?? undefined,
    })
  }
  return data
}

export async function deleteQaFinding(
  admin: TypedSupabaseClient,
  findingId: string
): Promise<void> {
  const { error } = await admin.from("qa_findings").delete().eq("id", findingId)
  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not remove the stale QA finding.",
      cause: error,
    })
  }
}
