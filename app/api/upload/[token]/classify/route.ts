/** Suggest a checklist item for one uploaded file without storing the file. */

import { randomUUID } from "node:crypto"
import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import {
  SMART_SORT_RATE_LIMIT,
  SMART_SORT_RATE_WINDOW_MS,
} from "@/lib/constants"
import { listChecklistItems } from "@/lib/data/checklists"
import { getActiveUploadLink } from "@/lib/data/upload-links"
import { getServerEnv } from "@/lib/env/server"
import { AppError } from "@/lib/errors"
import { prepareDocumentInput } from "@/lib/ingestion/prepare"
import { classifyDocumentForChecklist } from "@/lib/inference/smart-sort"
import { hashPortalToken } from "@/lib/portal/tokens"
import { smartSortRateLimiter } from "@/lib/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"
import { sanitizeFilename, validateUploadBatch } from "@/lib/validation/files"

export const runtime = "nodejs"

function isUploadedFile(value: FormDataEntryValue): value is File {
  return typeof value !== "string"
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
    const rate = smartSortRateLimiter.check(
      `${hashPortalToken(token)}:${clientKey}`,
      { limit: SMART_SORT_RATE_LIMIT, windowMs: SMART_SORT_RATE_WINDOW_MS }
    )
    if (!rate.allowed) {
      throw new AppError("RATE_LIMITED", {
        message: "Too many file classification attempts. Wait a moment and try again.",
      })
    }

    const env = getServerEnv()
    const declaredLength = Number(request.headers.get("content-length") ?? "")
    const maxBytes = env.MAX_FILE_SIZE_MB * 1024 * 1024 + 1024 * 1024
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new AppError("FILE_TOO_LARGE")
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
    const fileEntry = [...formData.values()].find(isUploadedFile)
    if (fileEntry === undefined) {
      throw new AppError("VALIDATION_ERROR", {
        message: "Choose one file to classify.",
      })
    }
    const buffer = new Uint8Array(await fileEntry.arrayBuffer())
    const filename = sanitizeFilename(fileEntry.name)
    const batch = validateUploadBatch({
      existingDocumentCount: 0,
      files: [{ filename, size: fileEntry.size, buffer }],
      limits: {
        maxDocuments: 1,
        maxFileSizeBytes: env.MAX_FILE_SIZE_MB * 1024 * 1024,
      },
    })
    const accepted = batch.accepted[0]
    if (accepted === undefined) {
      throw new AppError(batch.rejected[0]?.code ?? "UNSUPPORTED_FILE_TYPE", {
        message: batch.rejected[0]?.message,
      })
    }

    const admin = createAdminClient()
    const link = await getActiveUploadLink(admin, token)
    if (link === null) {
      throw new AppError("NOT_FOUND", {
        message: "This upload link is invalid, expired, or has been replaced.",
      })
    }
    const items = await listChecklistItems(admin, link.case_id)
    const prepared = await prepareDocumentInput(
      { id: randomUUID(), filename: accepted.filename },
      accepted.buffer
    )
    const result = await classifyDocumentForChecklist({
      prepared,
      checklistItems: items.map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description,
        category: item.category,
      })),
    })

    return jsonResponse({
      filename: accepted.filename,
      status: result.status,
      suggestion: result.suggestion,
    })
  } catch (error) {
    return errorResponse(error)
  }
}
