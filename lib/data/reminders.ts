import "server-only"

import { AppError } from "@/lib/errors"
import type { TypedSupabaseClient } from "@/lib/supabase/types"
import type { ReminderInsert, ReminderRow } from "@/lib/supabase/database.types"

export async function insertReminder(
  admin: TypedSupabaseClient,
  input: ReminderInsert
): Promise<ReminderRow> {
  const { data, error } = await admin
    .from("reminders")
    .insert(input)
    .select("*")
    .single()
  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not record the prepared reminder.",
      cause: error ?? undefined,
    })
  }
  return data
}
