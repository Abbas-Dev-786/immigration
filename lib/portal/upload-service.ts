import "server-only"

import { randomUUID } from "node:crypto"

import type { AppendCaseEventInput } from "@/lib/audit"
import { documentStoragePath } from "@/lib/data/storage"
import { AppError } from "@/lib/errors"
import type {
  CaseRow,
  ChecklistItemRow,
  DocumentInsert,
  DocumentRow,
  UploadLinkRow,
} from "@/lib/supabase/database.types"
import type {
  DocumentUploadResponse,
  RejectedUploadResponse,
} from "@/lib/types"
import {
  estimateInitialPageCount,
  validateUploadBatch,
  type IncomingFile,
  type UploadLimits,
} from "@/lib/validation/files"

export interface PortalUploadStore {
  resolveActiveLink(
    rawToken: string,
    now: Date
  ): Promise<{ readonly link: UploadLinkRow; readonly caseRow: CaseRow } | null>
  getChecklistItem(
    caseId: string,
    itemId: string
  ): Promise<ChecklistItemRow | null>
  listDocuments(caseId: string): Promise<readonly DocumentRow[]>
  insertDocument(input: DocumentInsert): Promise<DocumentRow>
  markItemReceived(itemId: string): Promise<ChecklistItemRow>
  appendEvent(input: AppendCaseEventInput): Promise<void>
  touchLink(linkId: string, now: Date): Promise<void>
}

export interface PortalUploadDeps {
  readonly store: PortalUploadStore
  readonly uploadFile: (params: {
    readonly path: string
    readonly buffer: Uint8Array
    readonly contentType: string
  }) => Promise<void>
  readonly removeFile?: (path: string) => Promise<void>
  readonly limits: UploadLimits
  readonly now?: Date
}

export interface PortalUploadParams {
  readonly rawToken: string
  readonly itemId: string
  readonly files: readonly IncomingFile[]
  readonly deps: PortalUploadDeps
}

export async function handlePortalUpload(
  params: PortalUploadParams
): Promise<DocumentUploadResponse> {
  const now = params.deps.now ?? new Date()
  if (params.files.length === 0) {
    throw new AppError("VALIDATION_ERROR", {
      message: "Choose at least one file to upload.",
    })
  }

  const context = await params.deps.store.resolveActiveLink(
    params.rawToken,
    now
  )
  if (context === null) {
    throw new AppError("NOT_FOUND", {
      message: "This upload link is invalid, expired, or has been replaced.",
    })
  }

  const item = await params.deps.store.getChecklistItem(
    context.caseRow.id,
    params.itemId
  )
  if (item === null) {
    throw new AppError("VALIDATION_ERROR", {
      message: "That checklist item does not belong to this upload link.",
    })
  }

  const existingDocuments = await params.deps.store.listDocuments(
    context.caseRow.id
  )
  const documentIdBySha = new Map(
    existingDocuments.map(
      (document) => [document.file_sha256, document.id] as const
    )
  )
  const batch = validateUploadBatch({
    existingDocumentCount: existingDocuments.length,
    files: params.files,
    limits: params.deps.limits,
  })

  const created: DocumentRow[] = []
  const rejected: RejectedUploadResponse[] = [...batch.rejected]

  for (const upload of batch.accepted) {
    const duplicateOf = documentIdBySha.get(upload.sha256)
    if (duplicateOf !== undefined) {
      rejected.push({
        filename: upload.filename,
        code: "DUPLICATE_DOCUMENT",
        message: `"${upload.filename}" has already been uploaded to this case.`,
        existingDocumentId: duplicateOf,
      })
      continue
    }

    const documentId = randomUUID()
    const storagePath = documentStoragePath(
      context.caseRow.owner_id,
      context.caseRow.id,
      documentId,
      upload.detected.extension
    )

    await params.deps.uploadFile({
      path: storagePath,
      buffer: upload.buffer,
      contentType: upload.detected.mimeType,
    })

    let documentRow: DocumentRow
    try {
      documentRow = await params.deps.store.insertDocument({
        id: documentId,
        case_id: context.caseRow.id,
        filename: upload.filename,
        mime_type: upload.detected.mimeType,
        storage_path: storagePath,
        file_sha256: upload.sha256,
        page_count: estimateInitialPageCount(upload.detected.type),
        status: "queued",
        checklist_item_id: item.id,
        upload_source: "client",
      })
    } catch (error) {
      if (params.deps.removeFile !== undefined) {
        await params.deps.removeFile(storagePath).catch(() => undefined)
      }
      throw error
    }

    created.push(documentRow)
    documentIdBySha.set(upload.sha256, documentRow.id)

    await params.deps.store.appendEvent({
      caseId: context.caseRow.id,
      eventType: "client_document_uploaded",
      actorId: null,
      payload: {
        documentId: documentRow.id,
        checklistItemId: item.id,
        filename: documentRow.filename,
        uploadSource: "client",
      },
    })
  }

  if (created.length > 0) {
    await params.deps.store.markItemReceived(item.id)
    await params.deps.store.touchLink(context.link.id, now)
  }

  return { documents: created, rejected }
}
