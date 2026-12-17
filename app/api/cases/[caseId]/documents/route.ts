/**
 * Document collection endpoints for a case.
 *   GET  /api/cases/[caseId]/documents — list documents
 *   POST /api/cases/[caseId]/documents — multipart upload (one or more files)
 *
 * Files are validated by magic bytes, size and count limits; duplicates are
 * detected by SHA-256. Valid files are still accepted when siblings are rejected.
 */

import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse, jsonResponse } from "@/lib/api/response";
import { appendCaseEvent } from "@/lib/audit";
import { requireCaseOwner } from "@/lib/auth";
import { listDocuments, insertDocument } from "@/lib/data/documents";
import { documentStoragePath, uploadDocumentObject } from "@/lib/data/storage";
import { getServerEnv } from "@/lib/env/server";
import { AppError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import type { DocumentRow, DocumentUploadResponse, RejectedUploadResponse } from "@/lib/types";
import {
  estimateInitialPageCount,
  sanitizeFilename,
  validateUploadBatch,
  type IncomingFile,
} from "@/lib/validation/files";

export const runtime = "nodejs";

function isUploadedFile(value: FormDataEntryValue): value is File {
  return typeof value !== "string";
}

async function readIncomingFiles(request: NextRequest): Promise<IncomingFile[]> {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch (cause) {
    throw new AppError("VALIDATION_ERROR", {
      message: "Upload must be sent as multipart/form-data.",
      cause,
    });
  }

  const files: IncomingFile[] = [];
  for (const value of formData.values()) {
    if (!isUploadedFile(value)) continue;
    const buffer = new Uint8Array(await value.arrayBuffer());
    files.push({ filename: sanitizeFilename(value.name), size: value.size, buffer });
  }
  return files;
}

export async function GET(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>,
): Promise<Response> {
  try {
    const { caseId } = await context.params;
    const { supabase } = await requireCaseOwner(caseId);
    const documents = await listDocuments(supabase, caseId);
    return jsonResponse({ documents });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(
  request: NextRequest,
  context: RouteParams<{ caseId: string }>,
): Promise<Response> {
  try {
    const { caseId } = await context.params;
    const { user, supabase } = await requireCaseOwner(caseId);
    const env = getServerEnv();
    const admin = createAdminClient();

    // Guard against oversized requests before buffering the multipart body.
    const declaredLength = Number(request.headers.get("content-length") ?? "");
    const maxTotalBytes = env.MAX_FILE_SIZE_MB * 1024 * 1024 * env.MAX_DOCUMENTS_PER_CASE + 1024 * 1024;
    if (Number.isFinite(declaredLength) && declaredLength > maxTotalBytes) {
      throw new AppError("FILE_TOO_LARGE", {
        message: "The upload exceeds the total size allowed for this case.",
      });
    }

    const incomingFiles = await readIncomingFiles(request);
    if (incomingFiles.length === 0) {
      throw new AppError("VALIDATION_ERROR", { message: "No files were included in the upload." });
    }

    const existingDocuments = await listDocuments(supabase, caseId);
    const documentIdBySha = new Map(existingDocuments.map((doc) => [doc.file_sha256, doc.id]));

    const batch = validateUploadBatch({
      existingDocumentCount: existingDocuments.length,
      files: incomingFiles,
      limits: {
        maxDocuments: env.MAX_DOCUMENTS_PER_CASE,
        maxFileSizeBytes: env.MAX_FILE_SIZE_MB * 1024 * 1024,
      },
    });

    const created: DocumentRow[] = [];
    const rejected: RejectedUploadResponse[] = [...batch.rejected];

    for (const upload of batch.accepted) {
      const duplicateOf = documentIdBySha.get(upload.sha256);
      if (duplicateOf !== undefined) {
        rejected.push({
          filename: upload.filename,
          code: "DUPLICATE_DOCUMENT",
          message: `"${upload.filename}" has already been uploaded to this case.`,
          existingDocumentId: duplicateOf,
        });
        continue;
      }

      const documentId = randomUUID();
      const storagePath = documentStoragePath(user.id, caseId, documentId, upload.detected.extension);

      await uploadDocumentObject(admin, {
        path: storagePath,
        buffer: upload.buffer,
        contentType: upload.detected.mimeType,
      });

      const documentRow = await insertDocument(admin, {
        id: documentId,
        case_id: caseId,
        filename: upload.filename,
        mime_type: upload.detected.mimeType,
        storage_path: storagePath,
        file_sha256: upload.sha256,
        page_count: estimateInitialPageCount(upload.detected.type),
        status: "queued",
      });

      created.push(documentRow);
      documentIdBySha.set(upload.sha256, documentRow.id);

      await appendCaseEvent(admin, {
        caseId,
        eventType: "document_uploaded",
        actorId: user.id,
        payload: { documentId: documentRow.id, filename: documentRow.filename },
      });
    }

    const body: DocumentUploadResponse = { documents: created, rejected };
    return jsonResponse(body, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
