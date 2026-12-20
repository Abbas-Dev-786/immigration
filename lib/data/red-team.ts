import "server-only"

import { AppError } from "@/lib/errors"
import type { TypedSupabaseClient } from "@/lib/supabase/types"
import type {
  RedTeamReviewInsert,
  RedTeamReviewRow,
} from "@/lib/supabase/database.types"

export async function listRedTeamReviews(
  supabase: TypedSupabaseClient,
  caseId: string,
  limit = 12
): Promise<RedTeamReviewRow[]> {
  const { data, error } = await supabase
    .from("red_team_reviews")
    .select("*")
    .eq("case_id", caseId)
    .order("generated_at", { ascending: false })
    .limit(limit)

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load Red Team reviews.",
      cause: error,
    })
  }
  return data ?? []
}

export async function insertRedTeamReview(
  admin: TypedSupabaseClient,
  input: RedTeamReviewInsert
): Promise<RedTeamReviewRow> {
  const { data, error } = await admin
    .from("red_team_reviews")
    .insert(input)
    .select("*")
    .single()
  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not save the Red Team review.",
      cause: error ?? undefined,
    })
  }
  return data
}
