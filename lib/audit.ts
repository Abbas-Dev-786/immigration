/**
 * Case-level audit trail (`case_events`). Every event is append-only: this
 * module exposes no update or delete operations.
 */

import "server-only"

import { AppError } from "@/lib/errors"
import type { AdminSupabaseClient } from "@/lib/supabase/admin"
import type { Json } from "@/lib/supabase/database.types"

export const CASE_EVENT_TYPES = [
  "case_created",
  "demo_case_loaded",
  "portal_link_created",
  "intake_link_created",
  "intake_completed",
  "intake_summary_generated",
  "case_question_answered",
  "intake_follow_ups_generated",
  "red_team_completed",
  "checklist_item_created",
  "checklist_item_approved",
  "checklist_item_reopened",
  "client_document_uploaded",
  "document_uploaded",
  "document_deleted",
  "documents_prepared",
  "qa_completed",
  "qa_finding_resolved",
  "qa_finding_dismissed",
  "qa_finding_reopened",
  "reminder_prepared",
  "run_started",
  "document_completed",
  "document_failed",
  "run_completed",
  "review_accepted",
  "review_rejected",
  "review_deferred",
  "review_reopened",
] as const

export type CaseEventType = (typeof CASE_EVENT_TYPES)[number]

export interface AppendCaseEventInput {
  readonly caseId: string
  readonly eventType: CaseEventType
  readonly actorId?: string | null
  readonly payload?: Record<string, Json>
}

export async function appendCaseEvent(
  admin: AdminSupabaseClient,
  input: AppendCaseEventInput
): Promise<void> {
  const { error } = await admin.from("case_events").insert({
    case_id: input.caseId,
    event_type: input.eventType,
    actor_id: input.actorId ?? null,
    payload: input.payload ?? {},
  })

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not record the audit event.",
      cause: error,
    })
  }
}
