/**
 * Deterministically prepares derived document versions for a case.
 * POST /api/cases/[caseId]/documents/prepare
 */

import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { appendCaseEvent } from "@/lib/audit"
import { requireCaseOwner } from "@/lib/auth"
import { PREPARATION_VERSION } from "@/lib/constants"
import { listChecklistItems } from "@/lib/data/checklists"
import {
  deleteDocumentVersionsForCase,
  insertDocumentVersion,
  listDocumentVersions,
} from "@/lib/data/document-versions"
import { listDocuments } from "@/lib/data/documents"
import {
  downloadDocumentObject,
  removeStoragePrefix,
  uploadPreparedObject,
} from "@/lib/data/storage"
import { getServerEnv } from "@/lib/env/server"
import {
  prepareCaseDocuments,
  type PreparationStore,
  type PreparationStorage,
} from "@/lib/preparation/service"
import { createAdminClient } from "@/lib/supabase/admin"
import type { PreparationResponse } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 300

export async function POST(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>
): Promise<Response> {
  try {
    const { caseId } = await context.params
    const { user, caseRow } = await requireCaseOwner(caseId)
    const admin = createAdminClient()
    const env = getServerEnv()

    const store: PreparationStore = {
      listDocuments: (targetCaseId) => listDocuments(admin, targetCaseId),
      listChecklistItems: (targetCaseId) =>
        listChecklistItems(admin, targetCaseId),
      listVersions: (targetCaseId) => listDocumentVersions(admin, targetCaseId),
      deleteVersions: (targetCaseId) =>
        deleteDocumentVersionsForCase(admin, targetCaseId),
      insertVersion: (input) => insertDocumentVersion(admin, input),
      appendEvent: (input) => appendCaseEvent(admin, input),
    }
    const storage: PreparationStorage = {
      download: (path) => downloadDocumentObject(admin, path),
      upload: (params) => uploadPreparedObject(admin, params),
      removePrefix: (prefix) => removeStoragePrefix(admin, prefix),
    }

    const summary = await prepareCaseDocuments({
      caseId,
      ownerId: caseRow.owner_id,
      actorId: user.id,
      deps: {
        store,
        storage,
        config: {
          maxFileSizeBytes: env.PREPARED_MAX_FILE_SIZE_MB * 1024 * 1024,
          maxImageEdgePx: env.PREPARED_IMAGE_MAX_EDGE_PX,
          pagesPerPart: env.PREPARED_PDF_PAGES_PER_PART,
          preparationVersion: PREPARATION_VERSION,
        },
      },
    })

    const body: PreparationResponse = summary
    return jsonResponse(body)
  } catch (error) {
    return errorResponse(error)
  }
}
