/** Run deterministic packet QA checks for a case. POST /api/cases/[caseId]/qa */

import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { requireCaseOwner } from "@/lib/auth"
import { runCaseQaForAdmin } from "@/lib/qa/admin-runner"
import { createAdminClient } from "@/lib/supabase/admin"
import type { QaRunResponse } from "@/lib/types"

export const runtime = "nodejs"

export async function POST(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>
): Promise<Response> {
  try {
    const { caseId } = await context.params
    const { user } = await requireCaseOwner(caseId)
    const admin = createAdminClient()
    const summary = await runCaseQaForAdmin(admin, {
      caseId,
      actorId: user.id,
    })
    const body: QaRunResponse = summary
    return jsonResponse(body)
  } catch (error) {
    return errorResponse(error)
  }
}
