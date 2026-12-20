/**
 * Add a custom checklist item to a case owned by the signed-in consultant.
 * POST /api/cases/[caseId]/checklist
 */

import type { NextRequest } from "next/server"
import { z } from "zod"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { parseJsonBody } from "@/lib/api/validation"
import { appendCaseEvent } from "@/lib/audit"
import { requireCaseOwner } from "@/lib/auth"
import { listChecklistItems, insertChecklistItem } from "@/lib/data/checklists"
import { createAdminClient } from "@/lib/supabase/admin"
import type { ChecklistItemResponse } from "@/lib/types"

export const runtime = "nodejs"

const addItemSchema = z.strictObject({
  title: z.string().trim().min(1, "Title is required.").max(160),
  description: z.string().trim().max(500).optional().nullable(),
  category: z
    .enum(["identity", "education", "finance", "application", "other"])
    .default("other"),
  required: z.boolean().default(true),
})

export async function POST(
  request: NextRequest,
  context: RouteParams<{ caseId: string }>
): Promise<Response> {
  try {
    const { caseId } = await context.params
    const { user, supabase } = await requireCaseOwner(caseId)
    const input = await parseJsonBody(request, addItemSchema)
    const admin = createAdminClient()

    const existing = await listChecklistItems(supabase, caseId)
    const nextSortOrder =
      existing.reduce((max, item) => Math.max(max, item.sort_order), -1) + 1

    const item = await insertChecklistItem(admin, {
      case_id: caseId,
      title: input.title,
      description: input.description ?? null,
      category: input.category,
      required: input.required,
      status: "missing",
      sort_order: nextSortOrder,
      single_package: false,
    })

    await appendCaseEvent(admin, {
      caseId,
      eventType: "checklist_item_created",
      actorId: user.id,
      payload: { itemId: item.id, title: item.title },
    })

    const body: ChecklistItemResponse = { item }
    return jsonResponse(body, { status: 201 })
  } catch (error) {
    return errorResponse(error)
  }
}
