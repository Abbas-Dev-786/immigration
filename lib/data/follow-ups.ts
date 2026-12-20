import "server-only"

import { AppError } from "@/lib/errors"
import type { TypedSupabaseClient } from "@/lib/supabase/types"
import type {
  IntakeFollowUpRoundInsert,
  IntakeFollowUpRoundRow,
} from "@/lib/supabase/database.types"

export async function listIntakeFollowUpRounds(
  supabase: TypedSupabaseClient,
  caseId: string,
  limit = 12
): Promise<IntakeFollowUpRoundRow[]> {
  const { data, error } = await supabase
    .from("intake_follow_up_rounds")
    .select("*")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load intake follow-up rounds.",
      cause: error,
    })
  }
  return data ?? []
}

export async function insertIntakeFollowUpRound(
  admin: TypedSupabaseClient,
  input: IntakeFollowUpRoundInsert
): Promise<IntakeFollowUpRoundRow> {
  const { data, error } = await admin
    .from("intake_follow_up_rounds")
    .insert(input)
    .select("*")
    .single()
  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not save the follow-up round.",
      cause: error ?? undefined,
    })
  }
  return data
}
