import "server-only"

import { AppError } from "@/lib/errors"
import type { TypedSupabaseClient } from "@/lib/supabase/types"
import type {
  CaseQuestionInsert,
  CaseQuestionRow,
} from "@/lib/supabase/database.types"

export async function listCaseQuestions(
  supabase: TypedSupabaseClient,
  caseId: string,
  limit = 12
): Promise<CaseQuestionRow[]> {
  const { data, error } = await supabase
    .from("case_questions")
    .select("*")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load case questions.",
      cause: error,
    })
  }
  return data ?? []
}

export async function insertCaseQuestion(
  admin: TypedSupabaseClient,
  input: CaseQuestionInsert
): Promise<CaseQuestionRow> {
  const { data, error } = await admin
    .from("case_questions")
    .insert(input)
    .select("*")
    .single()
  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not save the case answer.",
      cause: error ?? undefined,
    })
  }
  return data
}
