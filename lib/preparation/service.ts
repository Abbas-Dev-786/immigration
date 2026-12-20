import "server-only"

import type { AppendCaseEventInput } from "@/lib/audit"
import { toAppError } from "@/lib/errors"
import { sha256Hex } from "@/lib/validation/files"
import type {
  ChecklistItemRow,
  DocumentRow,
  DocumentVersionInsert,
  DocumentVersionKind,
  DocumentVersionRow,
  Json,
} from "@/lib/supabase/database.types"

import { preparedFilename } from "./filenames"
import { prepareImageDerivative } from "./images"
import {
  compressPdfToTarget,
  imageJpegToPdf,
  inspectPdf,
  mergePdfs,
  splitPdf,
} from "./pdf"

export interface PreparationConfig {
  readonly maxFileSizeBytes: number
  readonly maxImageEdgePx: number
  readonly pagesPerPart: number
  readonly preparationVersion: string
}

export interface PreparationStore {
  listDocuments(caseId: string): Promise<DocumentRow[]>
  listChecklistItems(caseId: string): Promise<ChecklistItemRow[]>
  listVersions(caseId: string): Promise<DocumentVersionRow[]>
  deleteVersions(caseId: string): Promise<void>
  insertVersion(input: DocumentVersionInsert): Promise<DocumentVersionRow>
  appendEvent(input: AppendCaseEventInput): Promise<void>
}

export interface PreparationStorage {
  download(path: string): Promise<Uint8Array>
  upload(params: {
    readonly path: string
    readonly buffer: Uint8Array
    readonly contentType: string
  }): Promise<void>
  removePrefix(prefix: string): Promise<void>
}

export interface PreparationError {
  readonly documentId: string | null
  readonly filename: string
  readonly code: string
  readonly message: string
}

export interface PreparationSummary {
  readonly documentsProcessed: number
  readonly versionsCreated: number
  readonly packagesCreated: number
  readonly errors: readonly PreparationError[]
}

export interface PrepareCaseParams {
  readonly caseId: string
  readonly ownerId: string
  readonly actorId: string | null
  readonly deps: {
    readonly store: PreparationStore
    readonly storage: PreparationStorage
    readonly config: PreparationConfig
    readonly now?: Date
  }
}

interface PreparedSource {
  readonly buffer: Uint8Array
  readonly mimeType: string
  readonly pageCount: number | null
  readonly versionFilename: string
}

export function preparedStoragePrefix(ownerId: string, caseId: string): string {
  return `${ownerId}/${caseId}/prepared`
}

export function preparedStoragePath(
  ownerId: string,
  caseId: string,
  kind: DocumentVersionKind,
  filename: string
): string {
  return `${preparedStoragePrefix(ownerId, caseId)}/${kind}/${filename}`
}

function mimeToExtension(mimeType: string): string | null {
  switch (mimeType) {
    case "application/pdf":
      return "pdf"
    case "image/jpeg":
    case "image/png":
      return "jpg"
    case "text/plain":
      return "txt"
    default:
      return null
  }
}

export async function prepareCaseDocuments(
  params: PrepareCaseParams
): Promise<PreparationSummary> {
  const { store, storage, config } = params.deps
  const documents = await store.listDocuments(params.caseId)
  const items = await store.listChecklistItems(params.caseId)
  const itemById = new Map(items.map((item) => [item.id, item] as const))
  const docsByItem = new Map<string, DocumentRow[]>()
  for (const document of documents) {
    if (document.checklist_item_id === null) continue
    const existing = docsByItem.get(document.checklist_item_id)
    if (existing === undefined)
      docsByItem.set(document.checklist_item_id, [document])
    else existing.push(document)
  }

  // Derived versions are reproducible. Rebuild them from current sources.
  await store.deleteVersions(params.caseId)
  await storage.removePrefix(
    preparedStoragePrefix(params.ownerId, params.caseId)
  )

  const errors: PreparationError[] = []
  const preparedByDocument = new Map<string, PreparedSource>()
  let versionsCreated = 0
  let packagesCreated = 0
  let documentsProcessed = 0

  async function insertDerivedVersion(
    input: Omit<DocumentVersionInsert, "created_by" | "preparation_version">
  ): Promise<DocumentVersionRow> {
    const row = await store.insertVersion({
      ...input,
      preparation_version: config.preparationVersion,
      created_by: params.actorId,
    })
    versionsCreated += 1
    return row
  }

  for (const document of documents) {
    try {
      const original = await storage.download(document.storage_path)
      const item =
        document.checklist_item_id !== null
          ? (itemById.get(document.checklist_item_id) ?? null)
          : null
      const itemOrder = item?.sort_order ?? null
      const itemTitle = item?.title ?? "Unassigned documents"
      const extension = mimeToExtension(document.mime_type)
      if (extension === null) {
        throw toAppError(
          new Error(`Unsupported MIME type ${document.mime_type}`)
        )
      }

      if (document.mime_type === "application/pdf") {
        const inspection = await inspectPdf(original)
        let normalizedBuffer: Uint8Array = original
        let preparationMetadata: Record<string, Json> = {
          rasterized: false,
          targetMet: true,
          sourceByteLength: original.byteLength,
        }

        if (original.byteLength > config.maxFileSizeBytes) {
          const compressed = await compressPdfToTarget(original, {
            maxBytes: config.maxFileSizeBytes,
            maxEdgePx: config.maxImageEdgePx,
          })
          normalizedBuffer = compressed.buffer
          preparationMetadata = {
            rasterized: true,
            targetMet: compressed.targetMet,
            attempts: compressed.attempts,
            renderScale: compressed.renderScale,
            quality: compressed.quality,
            sourceByteLength: original.byteLength,
          }
        }

        const filename = preparedFilename({
          itemOrder,
          itemTitle,
          sourceFilename: document.filename,
          variant: "normalized",
          extension: "pdf",
          version: config.preparationVersion,
        })
        const path = preparedStoragePath(
          params.ownerId,
          params.caseId,
          "normalized",
          filename
        )
        await storage.upload({
          path,
          buffer: normalizedBuffer,
          contentType: "application/pdf",
        })
        await insertDerivedVersion({
          case_id: params.caseId,
          source_document_id: document.id,
          checklist_item_id: item?.id ?? null,
          kind: "normalized",
          filename,
          storage_path: path,
          mime_type: "application/pdf",
          size_bytes: normalizedBuffer.byteLength,
          page_count: inspection.pageCount,
          sha256: sha256Hex(normalizedBuffer),
          metadata: preparationMetadata,
        })
        preparedByDocument.set(document.id, {
          buffer: normalizedBuffer,
          mimeType: "application/pdf",
          pageCount: inspection.pageCount,
          versionFilename: filename,
        })

        if (inspection.pageCount > config.pagesPerPart) {
          const parts = await splitPdf(normalizedBuffer, config.pagesPerPart)
          for (const part of parts) {
            const partFilename = preparedFilename({
              itemOrder,
              itemTitle,
              sourceFilename: document.filename,
              variant: "page",
              pageStart: part.pageStart,
              pageEnd: part.pageEnd,
              extension: "pdf",
              version: config.preparationVersion,
            })
            const partPath = preparedStoragePath(
              params.ownerId,
              params.caseId,
              "page",
              partFilename
            )
            await storage.upload({
              path: partPath,
              buffer: part.buffer,
              contentType: "application/pdf",
            })
            await insertDerivedVersion({
              case_id: params.caseId,
              source_document_id: document.id,
              checklist_item_id: item?.id ?? null,
              kind: "page",
              filename: partFilename,
              storage_path: partPath,
              mime_type: "application/pdf",
              size_bytes: part.buffer.byteLength,
              page_count: part.pageEnd - part.pageStart + 1,
              sha256: sha256Hex(part.buffer),
              metadata: {
                pageStart: part.pageStart,
                pageEnd: part.pageEnd,
                sourceVersionFilename: filename,
              },
            })
          }
        }
      } else if (
        document.mime_type === "image/jpeg" ||
        document.mime_type === "image/png"
      ) {
        const image = await prepareImageDerivative(original, {
          maxBytes: config.maxFileSizeBytes,
          maxEdgePx: config.maxImageEdgePx,
        })
        const filename = preparedFilename({
          itemOrder,
          itemTitle,
          sourceFilename: document.filename,
          variant: "normalized",
          extension: "jpg",
          version: config.preparationVersion,
        })
        const path = preparedStoragePath(
          params.ownerId,
          params.caseId,
          "normalized",
          filename
        )
        await storage.upload({
          path,
          buffer: image.buffer,
          contentType: "image/jpeg",
        })
        await insertDerivedVersion({
          case_id: params.caseId,
          source_document_id: document.id,
          checklist_item_id: item?.id ?? null,
          kind: "normalized",
          filename,
          storage_path: path,
          mime_type: "image/jpeg",
          size_bytes: image.buffer.byteLength,
          page_count: 1,
          sha256: sha256Hex(image.buffer),
          metadata: {
            width: image.width,
            height: image.height,
            attempts: image.attempts,
            targetMet: image.targetMet,
            quality: image.quality,
            edgeLimitPx: image.edgeLimitPx,
            sourceByteLength: original.byteLength,
          },
        })
        preparedByDocument.set(document.id, {
          buffer: image.buffer,
          mimeType: "image/jpeg",
          pageCount: 1,
          versionFilename: filename,
        })
      } else {
        const filename = preparedFilename({
          itemOrder,
          itemTitle,
          sourceFilename: document.filename,
          variant: "normalized",
          extension: "txt",
          version: config.preparationVersion,
        })
        const path = preparedStoragePath(
          params.ownerId,
          params.caseId,
          "normalized",
          filename
        )
        await storage.upload({
          path,
          buffer: original,
          contentType: "text/plain",
        })
        await insertDerivedVersion({
          case_id: params.caseId,
          source_document_id: document.id,
          checklist_item_id: item?.id ?? null,
          kind: "normalized",
          filename,
          storage_path: path,
          mime_type: "text/plain",
          size_bytes: original.byteLength,
          page_count: 1,
          sha256: sha256Hex(original),
          metadata: { copied: true },
        })
        preparedByDocument.set(document.id, {
          buffer: original,
          mimeType: "text/plain",
          pageCount: 1,
          versionFilename: filename,
        })
      }

      documentsProcessed += 1
    } catch (error) {
      const appError = toAppError(error)
      errors.push({
        documentId: document.id,
        filename: document.filename,
        code: appError.code,
        message: appError.message,
      })
    }
  }

  for (const item of items) {
    if (!item.single_package) continue
    const assigned = docsByItem.get(item.id) ?? []
    if (assigned.length === 0) continue

    try {
      const preparedSources = assigned.map((document) =>
        preparedByDocument.get(document.id)
      )
      if (preparedSources.some((source) => source === undefined)) {
        throw new Error("One or more source documents could not be prepared.")
      }
      const sources = preparedSources as PreparedSource[]
      const pdfInputs: Uint8Array[] = []
      for (const source of sources) {
        if (source.mimeType === "application/pdf") {
          pdfInputs.push(source.buffer)
        } else if (source.mimeType === "image/jpeg") {
          pdfInputs.push(await imageJpegToPdf(source.buffer))
        } else {
          throw new Error(
            "Single-package preparation supports PDFs and images only."
          )
        }
      }

      const merged = await mergePdfs(pdfInputs)
      const mergedInspection = await inspectPdf(merged)
      const filename = preparedFilename({
        itemOrder: item.sort_order,
        itemTitle: item.title,
        sourceFilename: "package",
        variant: "package",
        extension: "pdf",
        version: config.preparationVersion,
      })
      const path = preparedStoragePath(
        params.ownerId,
        params.caseId,
        "package",
        filename
      )
      await storage.upload({
        path,
        buffer: merged,
        contentType: "application/pdf",
      })
      await insertDerivedVersion({
        case_id: params.caseId,
        source_document_id: null,
        checklist_item_id: item.id,
        kind: "package",
        filename,
        storage_path: path,
        mime_type: "application/pdf",
        size_bytes: merged.byteLength,
        page_count: mergedInspection.pageCount,
        sha256: sha256Hex(merged),
        metadata: {
          sourceDocumentIds: assigned.map((document) => document.id),
          sourceFilenames: assigned.map((document) => document.filename),
          sourceVersionFilenames: sources.map(
            (source) => source.versionFilename
          ),
        },
      })
      packagesCreated += 1
    } catch (error) {
      const appError = toAppError(error)
      errors.push({
        documentId: null,
        filename: item.title,
        code: "PACKAGE_NOT_CREATED",
        message:
          appError.code === "UNKNOWN"
            ? appError.message
            : `${appError.message} The individual prepared files are still available.`,
      })
    }
  }

  await store.appendEvent({
    caseId: params.caseId,
    eventType: "documents_prepared",
    actorId: params.actorId,
    payload: {
      documentsProcessed,
      versionsCreated,
      packagesCreated,
      errorCount: errors.length,
    },
  })

  return {
    documentsProcessed,
    versionsCreated,
    packagesCreated,
    errors,
  }
}
