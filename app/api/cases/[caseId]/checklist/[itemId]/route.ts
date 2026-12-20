/**
 * Consultant checklist review action.
 * PATCH /api/cases/[caseId]/checklist/[itemId] — approve or reopen an item.
 */

import type { NextRequest } from "next/server"
import { z } from "zod"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { parseJsonBody } from "@/lib/api/validation"
import { appendCaseEvent } from "@/lib/audit"
import { requireCaseOwner } from "@/lib/auth"
import { checklistStatusAfterAction } from "@/lib/checklists/state"
import {
  countDocumentsForChecklistItem,
  getChecklistItemById,
  updateChecklistItem,
} from "@/lib/data/checklists"
import { AppError } from "@/lib/errors"
import { createAdminClient } from "@/lib/supabase/admin"
import type { ChecklistItemResponse } from "@/lib/types"

export const runtime = "nodejs"

const actionSchema = z.strictObject({
  action: z.enum(["approve", "reopen"]),
  note: z.string().trim().max(500).optional().nullable(),
})

export async function PATCH(
  request: NextRequest,
  context: RouteParams<{ caseId: string; itemId: string }>
): Promise<Response> {
  try {
    const { caseId, itemId } = await context.params
    const { user, supabase } = await requireCaseOwner(caseId)
    const input = await parseJsonBody(request, actionSchema)
    const admin = createAdminClient()

    const item = await getChecklistItemById(supabase, caseId, itemId)
    if (item === null) {
      throw new AppError("NOT_FOUND", {
        message: "The requested checklist item was not found.",
      })
    }

    const hasDocuments =
      (await countDocumentsForChecklistItem(admin, itemId)) > 0
    const nextStatus = checklistStatusAfterAction(
      item.status,
      input.action,
      hasDocuments
    )
    const updated = await updateChecklistItem(admin, itemId, {
      status: nextStatus,
      approved_at: nextStatus === "approved" ? new Date().toISOString() : null,
      consultant_note: input.note ?? null,
    })

    await appendCaseEvent(admin, {
      caseId,
      eventType:
        input.action === "approve"
          ? "checklist_item_approved"
          : "checklist_item_reopened",
      actorId: user.id,
      payload: { itemId: item.id, title: item.title, status: nextStatus },
    })

    const body: ChecklistItemResponse = { item: updated }
    return jsonResponse(body)
  } catch (error) {
    return errorResponse(error)
  }
}
