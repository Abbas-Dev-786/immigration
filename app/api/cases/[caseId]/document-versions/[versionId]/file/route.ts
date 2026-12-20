/** Opens a prepared derived file through a short-lived signed storage URL. */

import { NextResponse, type NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse } from "@/lib/api/response"
import { requireCaseOwner } from "@/lib/auth"
import { getDocumentVersionById } from "@/lib/data/document-versions"
import { createSignedDocumentUrl } from "@/lib/data/storage"
import { AppError } from "@/lib/errors"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"

export async function GET(
  _request: NextRequest,
  context: RouteParams<{ caseId: string; versionId: string }>
): Promise<Response> {
  try {
    const { caseId, versionId } = await context.params
    const { supabase } = await requireCaseOwner(caseId)
    const version = await getDocumentVersionById(supabase, caseId, versionId)
    if (version === null) {
      throw new AppError("NOT_FOUND", {
        message: "The requested prepared file was not found.",
      })
    }
    const admin = createAdminClient()
    const signedUrl = await createSignedDocumentUrl(admin, version.storage_path)
    return NextResponse.redirect(signedUrl, { status: 302 })
  } catch (error) {
    return errorResponse(error)
  }
}
