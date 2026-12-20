/** Consultant resolution action for a QA finding. */

import type { NextRequest } from "next/server"
import { z } from "zod"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { parseJsonBody } from "@/lib/api/validation"
import { appendCaseEvent } from "@/lib/audit"
import { requireCaseOwner } from "@/lib/auth"
import { getQaFindingById, updateQaFinding } from "@/lib/data/qa"
import { AppError } from "@/lib/errors"
import { nextQaFindingStatus } from "@/lib/qa/state"
import { createAdminClient } from "@/lib/supabase/admin"
import type { QaFindingResponse } from "@/lib/types"

export const runtime = "nodejs"

const actionSchema = z.strictObject({
  action: z.enum(["resolve", "dismiss", "reopen"]),
  note: z.string().trim().max(500).optional().nullable(),
})

export async function PATCH(
  request: NextRequest,
  context: RouteParams<{ caseId: string; findingId: string }>
): Promise<Response> {
  try {
    const { caseId, findingId } = await context.params
    const { user, supabase } = await requireCaseOwner(caseId)
    const input = await parseJsonBody(request, actionSchema)
    const finding = await getQaFindingById(supabase, caseId, findingId)
    if (finding === null) {
      throw new AppError("NOT_FOUND", {
        message: "The requested QA finding was not found.",
      })
    }

    const nextStatus = nextQaFindingStatus(finding.status, input.action)
    const admin = createAdminClient()
    const updated = await updateQaFinding(admin, findingId, {
      status: nextStatus,
      consultant_note: input.note ?? null,
      resolved_by: nextStatus === "open" ? null : user.id,
      resolved_at: nextStatus === "open" ? null : new Date().toISOString(),
    })

    const eventType =
      input.action === "resolve"
        ? "qa_finding_resolved"
        : input.action === "dismiss"
          ? "qa_finding_dismissed"
          : "qa_finding_reopened"
    await appendCaseEvent(admin, {
      caseId,
      eventType,
      actorId: user.id,
      payload: {
        findingId: finding.id,
        ruleId: finding.rule_id,
        status: nextStatus,
      },
    })

    const body: QaFindingResponse = { finding: updated }
    return jsonResponse(body)
  } catch (error) {
    return errorResponse(error)
  }
}
