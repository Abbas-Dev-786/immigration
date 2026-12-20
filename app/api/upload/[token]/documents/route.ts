/**
 * Public client upload endpoint.
 * POST /api/upload/[token]/documents — multipart upload for one checklist item.
 *
 * The high-entropy token resolves the case server-side; the request never
 * supplies a case id or owner id. Validation and orchestration live in the
 * testable `handlePortalUpload` service.
 */

import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { appendCaseEvent } from "@/lib/audit"
import { getCaseById } from "@/lib/data/cases"
import {
  getChecklistItemById,
  markChecklistItemReceived,
} from "@/lib/data/checklists"
import { insertDocument, listDocuments } from "@/lib/data/documents"
import { removeDocumentObject, uploadDocumentObject } from "@/lib/data/storage"
import { getActiveUploadLink, touchUploadLink } from "@/lib/data/upload-links"
import { getServerEnv } from "@/lib/env/server"
import { AppError } from "@/lib/errors"
import {
  PORTAL_UPLOAD_RATE_LIMIT,
  PORTAL_UPLOAD_RATE_WINDOW_MS,
} from "@/lib/constants"
import { portalUploadRateLimiter } from "@/lib/rate-limit"
import {
  handlePortalUpload,
  type PortalUploadStore,
} from "@/lib/portal/upload-service"
import { hashPortalToken } from "@/lib/portal/tokens"
import { createAdminClient } from "@/lib/supabase/admin"
import type { DocumentUploadResponse } from "@/lib/types"
import { sanitizeFilename, type IncomingFile } from "@/lib/validation/files"

export const runtime = "nodejs"

function isUploadedFile(value: FormDataEntryValue): value is File {
  return typeof value !== "string"
}

async function readPortalFiles(formData: FormData): Promise<IncomingFile[]> {
  const files: IncomingFile[] = []
  for (const value of formData.values()) {
    if (!isUploadedFile(value)) continue
    const buffer = new Uint8Array(await value.arrayBuffer())
    files.push({
      filename: sanitizeFilename(value.name),
      size: value.size,
      buffer,
    })
  }
  return files
}

export async function POST(
  request: NextRequest,
  context: RouteParams<{ token: string }>
): Promise<Response> {
  try {
    const { token } = await context.params
    const forwardedFor = request.headers
      .get("x-forwarded-for")
      ?.split(",")[0]
      ?.trim()
    const clientKey =
      forwardedFor && forwardedFor.length > 0 ? forwardedFor : "unknown"
    const rateDecision = portalUploadRateLimiter.check(
      `${hashPortalToken(token)}:${clientKey}`,
      {
        limit: PORTAL_UPLOAD_RATE_LIMIT,
        windowMs: PORTAL_UPLOAD_RATE_WINDOW_MS,
      }
    )
    if (!rateDecision.allowed) {
      throw new AppError("RATE_LIMITED", {
        message: `Too many upload attempts. Try again in ${String(Math.ceil(rateDecision.retryAfterMs / 1000))} seconds.`,
        details: {
          retryAfterSeconds: Math.ceil(rateDecision.retryAfterMs / 1000),
        },
      })
    }
    const env = getServerEnv()
    const admin = createAdminClient()

    const declaredLength = Number(request.headers.get("content-length") ?? "")
    const maxTotalBytes =
      env.MAX_FILE_SIZE_MB * 1024 * 1024 * env.MAX_DOCUMENTS_PER_CASE +
      1024 * 1024
    if (Number.isFinite(declaredLength) && declaredLength > maxTotalBytes) {
      throw new AppError("FILE_TOO_LARGE", {
        message: "The upload exceeds the total size allowed for this case.",
      })
    }

    let formData: FormData
    try {
      formData = await request.formData()
    } catch (cause) {
      throw new AppError("VALIDATION_ERROR", {
        message: "Upload must be sent as multipart/form-data.",
        cause,
      })
    }

    const rawItemId = formData.get("checklist_item_id")
    const itemId = typeof rawItemId === "string" ? rawItemId.trim() : ""
    const files = await readPortalFiles(formData)

    const store: PortalUploadStore = {
      async resolveActiveLink(rawToken, now) {
        const link = await getActiveUploadLink(admin, rawToken, now)
        if (link === null) return null
        const caseRow = await getCaseById(admin, link.case_id)
        if (caseRow === null) return null
        return { link, caseRow }
      },
      getChecklistItem: (caseId, targetItemId) =>
        getChecklistItemById(admin, caseId, targetItemId),
      listDocuments: (caseId) => listDocuments(admin, caseId),
      insertDocument: (input) => insertDocument(admin, input),
      markItemReceived: (targetItemId) =>
        markChecklistItemReceived(admin, targetItemId),
      appendEvent: (input) => appendCaseEvent(admin, input),
      touchLink: (linkId, now) => touchUploadLink(admin, linkId, now),
    }

    const result: DocumentUploadResponse = await handlePortalUpload({
      rawToken: token,
      itemId,
      files,
      deps: {
        store,
        uploadFile: (params) => uploadDocumentObject(admin, params),
        removeFile: (path) => removeDocumentObject(admin, path),
        limits: {
          maxDocuments: env.MAX_DOCUMENTS_PER_CASE,
          maxFileSizeBytes: env.MAX_FILE_SIZE_MB * 1024 * 1024,
        },
      },
    })

    return jsonResponse(result, { status: 201 })
  } catch (error) {
    return errorResponse(error)
  }
}
