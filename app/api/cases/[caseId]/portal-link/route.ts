/**
 * Create a new secure client upload link for a case. Previous active links for
 * the same case are revoked; only a SHA-256 token hash is stored.
 * POST /api/cases/[caseId]/portal-link
 */

import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { appendCaseEvent } from "@/lib/audit"
import { requireCaseOwner } from "@/lib/auth"
import { createUploadLink } from "@/lib/data/upload-links"
import { createAdminClient } from "@/lib/supabase/admin"
import type { PortalLinkResponse } from "@/lib/types"

export const runtime = "nodejs"

export async function POST(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>
): Promise<Response> {
  try {
    const { caseId } = await context.params
    const { user } = await requireCaseOwner(caseId)
    const admin = createAdminClient()
    const created = await createUploadLink(admin, {
      caseId,
      createdBy: user.id,
    })

    await appendCaseEvent(admin, {
      caseId,
      eventType: "portal_link_created",
      actorId: user.id,
      payload: {
        linkId: created.link.id,
        expiresAt: created.link.expires_at,
      },
    })

    const body: PortalLinkResponse = {
      path: created.path,
      expiresAt: created.link.expires_at,
    }
    return jsonResponse(body, { status: 201 })
  } catch (error) {
    return errorResponse(error)
  }
}
