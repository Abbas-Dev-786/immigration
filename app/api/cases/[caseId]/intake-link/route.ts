/** Create a secure client intake link for a case's selected playbook. */

import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { appendCaseEvent } from "@/lib/audit"
import { requireCaseOwner } from "@/lib/auth"
import { createIntakeSession } from "@/lib/data/intakes"
import { AppError } from "@/lib/errors"
import { getPlaybook } from "@/lib/playbooks/catalog"
import { createAdminClient } from "@/lib/supabase/admin"
import type { IntakeLinkResponse } from "@/lib/types"

export const runtime = "nodejs"

export async function POST(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>
): Promise<Response> {
  try {
    const { caseId } = await context.params
    const { user, caseRow } = await requireCaseOwner(caseId)
    const playbook = getPlaybook(caseRow.playbook_key, caseRow.playbook_version)
    if (playbook === null) {
      throw new AppError("VALIDATION_ERROR", {
        message:
          "Select a starter playbook for this case before creating an intake link.",
      })
    }

    const admin = createAdminClient()
    const created = await createIntakeSession(admin, {
      caseId,
      playbookKey: playbook.key,
      playbookVersion: playbook.version,
      createdBy: user.id,
    })

    await appendCaseEvent(admin, {
      caseId,
      eventType: "intake_link_created",
      actorId: user.id,
      payload: {
        sessionId: created.session.id,
        expiresAt: created.session.expires_at,
        playbookKey: playbook.key,
        playbookVersion: playbook.version,
      },
    })

    const body: IntakeLinkResponse = {
      path: created.path,
      expiresAt: created.session.expires_at,
      playbookName: playbook.name,
    }
    return jsonResponse(body, { status: 201 })
  } catch (error) {
    return errorResponse(error)
  }
}
