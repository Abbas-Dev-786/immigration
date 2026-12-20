/**
 * Prepare a client reminder for missing checklist items.
 * POST /api/cases/[caseId]/reminders — returns a mailto: or WhatsApp deep link.
 * No third-party message is sent automatically in this phase.
 */

import type { NextRequest } from "next/server"
import { z } from "zod"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { parseJsonBody } from "@/lib/api/validation"
import { appendCaseEvent } from "@/lib/audit"
import { requireCaseOwner } from "@/lib/auth"
import { listChecklistItems } from "@/lib/data/checklists"
import { getClientById } from "@/lib/data/clients"
import { insertReminder } from "@/lib/data/reminders"
import { AppError } from "@/lib/errors"
import { buildReminderDraft } from "@/lib/reminders/message"
import { createAdminClient } from "@/lib/supabase/admin"
import type { ReminderResponse } from "@/lib/types"

export const runtime = "nodejs"

const reminderSchema = z.strictObject({
  channel: z.enum(["email", "whatsapp"]),
})

export async function POST(
  request: NextRequest,
  context: RouteParams<{ caseId: string }>
): Promise<Response> {
  try {
    const { caseId } = await context.params
    const { user, supabase, caseRow } = await requireCaseOwner(caseId)
    const input = await parseJsonBody(request, reminderSchema)

    const [items, client] = await Promise.all([
      listChecklistItems(supabase, caseId),
      caseRow.client_id !== null
        ? getClientById(supabase, caseRow.client_id)
        : Promise.resolve(null),
    ])
    const missing = items.filter((item) => item.status === "missing")
    if (missing.length === 0) {
      throw new AppError("VALIDATION_ERROR", {
        message:
          "There are no missing checklist items to remind the client about.",
      })
    }

    const recipient =
      input.channel === "email"
        ? (client?.email ?? null)
        : (client?.phone ?? null)
    const draft = buildReminderDraft({
      caseTitle: caseRow.title,
      clientName: client?.full_name ?? null,
      channel: input.channel,
      recipient,
      missingItems: missing.map((item) => item.title),
    })

    const admin = createAdminClient()
    const reminder = await insertReminder(admin, {
      case_id: caseId,
      channel: input.channel,
      recipient,
      checklist_item_ids: missing.map((item) => item.id),
      subject: draft.subject,
      body: draft.body,
      created_by: user.id,
    })

    await appendCaseEvent(admin, {
      caseId,
      eventType: "reminder_prepared",
      actorId: user.id,
      payload: {
        reminderId: reminder.id,
        channel: input.channel,
        missingItemCount: missing.length,
      },
    })

    const body: ReminderResponse = {
      reminder,
      actionUrl: draft.actionUrl,
    }
    return jsonResponse(body, { status: 201 })
  } catch (error) {
    return errorResponse(error)
  }
}
