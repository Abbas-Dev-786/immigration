/**
 * Opens a stored document by redirecting to a short-lived signed URL.
 * Only the case owner can reach this route (ownership is checked before the
 * signed URL is minted).
 */

import { NextResponse, type NextRequest } from "next/server";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse } from "@/lib/api/response";
import { requireCaseOwner } from "@/lib/auth";
import { getDocumentById } from "@/lib/data/documents";
import { createSignedDocumentUrl } from "@/lib/data/storage";
import { AppError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: RouteParams<{ caseId: string; documentId: string }>,
): Promise<Response> {
  try {
    const { caseId, documentId } = await context.params;
    const { supabase } = await requireCaseOwner(caseId);

    const documentRow = await getDocumentById(supabase, caseId, documentId);
    if (documentRow === null) {
      throw new AppError("NOT_FOUND", { message: "The requested document was not found." });
    }

    const admin = createAdminClient();
    const signedUrl = await createSignedDocumentUrl(admin, documentRow.storage_path);
    return NextResponse.redirect(signedUrl, { status: 302 });
  } catch (error) {
    return errorResponse(error);
  }
}
