/**
 * Remove a document from a case. Only documents without a completed extraction
 * may be removed; processed documents are part of the evidence record.
 */

import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, noContentResponse } from "@/lib/api/response"
import { appendCaseEvent } from "@/lib/audit"
import { requireCaseOwner } from "@/lib/auth"
import { recalculateChecklistItemStatus } from "@/lib/data/checklists"
import { deleteDocument, getDocumentById } from "@/lib/data/documents"
import { removeDocumentObject } from "@/lib/data/storage"
import { AppError } from "@/lib/errors"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"

export async function DELETE(
  _request: NextRequest,
  context: RouteParams<{ caseId: string; documentId: string }>
): Promise<Response> {
  try {
    const { caseId, documentId } = await context.params
    const { user, supabase } = await requireCaseOwner(caseId)

    const documentRow = await getDocumentById(supabase, caseId, documentId)
    if (documentRow === null) {
      throw new AppError("NOT_FOUND", {
        message: "The requested document was not found.",
      })
    }

    if (documentRow.status === "completed") {
      throw new AppError("VALIDATION_ERROR", {
        message: "Documents with a completed extraction cannot be removed.",
        details: { reason: "document_completed" },
      })
    }

    const admin = createAdminClient()
    await removeDocumentObject(admin, documentRow.storage_path)
    await deleteDocument(admin, documentRow.id)
    if (documentRow.checklist_item_id !== null) {
      await recalculateChecklistItemStatus(admin, documentRow.checklist_item_id)
    }

    await appendCaseEvent(admin, {
      caseId,
      eventType: "document_deleted",
      actorId: user.id,
      payload: { documentId: documentRow.id, filename: documentRow.filename },
    })

    return noContentResponse()
  } catch (error) {
    return errorResponse(error)
  }
}
