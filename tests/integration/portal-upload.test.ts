import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AppendCaseEventInput } from "@/lib/audit"
import { isAppError } from "@/lib/errors"
import {
  handlePortalUpload,
  type PortalUploadStore,
} from "@/lib/portal/upload-service"
import { sha256Hex } from "@/lib/validation/files"
import type {
  CaseRow,
  ChecklistItemRow,
  DocumentInsert,
  DocumentRow,
  UploadLinkRow,
} from "@/lib/supabase/database.types"

const NOW = new Date("2026-12-20T10:00:00.000Z")
const TOKEN = "a".repeat(43)

const CASE: CaseRow = {
  id: "case-1",
  owner_id: "owner-1",
  title: "Asha — study permit",
  description: null,
  status: "draft",
  is_synthetic: true,
  client_id: "client-1",
  template_key: "canada-study-permit-starter",
  playbook_key: null,
  playbook_version: null,
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
}

const LINK: UploadLinkRow = {
  id: "link-1",
  case_id: "case-1",
  token_hash: "b".repeat(64),
  expires_at: "2027-01-03T10:00:00.000Z",
  revoked_at: null,
  created_by: "owner-1",
  last_used_at: null,
  created_at: "2026-12-20T09:00:00.000Z",
}

function checklistItem(
  overrides: Partial<ChecklistItemRow> = {}
): ChecklistItemRow {
  return {
    id: "item-1",
    case_id: "case-1",
    title: "Passport bio page",
    description: "Clear passport identity page.",
    category: "identity",
    required: true,
    status: "missing",
    sort_order: 0,
    single_package: false,
    consultant_note: null,
    approved_at: null,
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:00:00.000Z",
    ...overrides,
  }
}

class MemoryPortalStore implements PortalUploadStore {
  readonly events: AppendCaseEventInput[] = []
  readonly touchedLinks: string[] = []
  readonly documents: DocumentRow[] = []
  readonly item: ChecklistItemRow
  readonly link: UploadLinkRow | null
  private counter = 0

  constructor(
    options: {
      readonly link?: UploadLinkRow | null
      readonly item?: ChecklistItemRow
      readonly documents?: readonly DocumentRow[]
    } = {}
  ) {
    this.link = options.link === undefined ? LINK : options.link
    this.item = options.item ?? checklistItem()
    this.documents.push(...(options.documents ?? []))
  }

  get caseRow(): CaseRow | null {
    return this.link === null ? null : CASE
  }

  async resolveActiveLink(rawToken: string, now: Date) {
    if (this.link === null || rawToken !== TOKEN) return null
    if (this.link.revoked_at !== null) return null
    if (new Date(this.link.expires_at).getTime() <= now.getTime()) return null
    return { link: this.link, caseRow: CASE }
  }

  async getChecklistItem(caseId: string, itemId: string) {
    if (itemId !== this.item.id) return null
    if (caseId !== this.item.case_id) return null
    return this.item
  }

  async listDocuments(caseId: string) {
    return this.documents.filter((document) => document.case_id === caseId)
  }

  async insertDocument(input: DocumentInsert) {
    this.counter += 1
    const row: DocumentRow = {
      id: input.id ?? `doc-new-${this.counter}`,
      case_id: input.case_id,
      filename: input.filename,
      mime_type: input.mime_type,
      storage_path: input.storage_path,
      file_sha256: input.file_sha256,
      page_count: input.page_count ?? null,
      status: input.status ?? "queued",
      error_code: input.error_code ?? null,
      error_message: input.error_message ?? null,
      extraction_run_id: input.extraction_run_id ?? null,
      checklist_item_id: input.checklist_item_id ?? null,
      upload_source: input.upload_source ?? "consultant",
      created_at: "2026-12-20T10:00:01.000Z",
      updated_at: "2026-12-20T10:00:01.000Z",
    }
    this.documents.push(row)
    return row
  }

  async markItemReceived(itemId: string) {
    if (itemId !== this.item.id) throw new Error("unexpected item")
    this.item.status = "received"
    this.item.approved_at = null
    return { ...this.item }
  }

  async appendEvent(input: AppendCaseEventInput) {
    this.events.push(input)
  }

  async touchLink(linkId: string) {
    this.touchedLinks.push(linkId)
  }
}

function pdfFile(name = "passport.pdf") {
  const buffer = new TextEncoder().encode(
    `%PDF-1.7\n1 0 obj\n<<>>\nendobj\n${name}\n`
  )
  return { filename: name, size: buffer.byteLength, buffer }
}

const LIMITS = { maxDocuments: 12, maxFileSizeBytes: 10 * 1024 * 1024 }

type UploadFileFn = (params: {
  readonly path: string
  readonly buffer: Uint8Array
  readonly contentType: string
}) => Promise<void>

let uploadFile: ReturnType<typeof vi.fn<UploadFileFn>>

beforeEach(() => {
  uploadFile = vi.fn<UploadFileFn>().mockResolvedValue(undefined)
})

describe("handlePortalUpload", () => {
  it("rejects an expired link before validating or storing files", async () => {
    const store = new MemoryPortalStore({
      link: { ...LINK, expires_at: "2026-12-20T10:00:00.000Z" },
    })

    const error = await handlePortalUpload({
      rawToken: TOKEN,
      itemId: "item-1",
      files: [pdfFile()],
      deps: { store, uploadFile, limits: LIMITS, now: NOW },
    }).then(
      () => null,
      (candidate: unknown) => candidate
    )

    expect(isAppError(error)).toBe(true)
    if (isAppError(error)) expect(error.code).toBe("NOT_FOUND")
    expect(uploadFile).not.toHaveBeenCalled()
    expect(store.documents).toHaveLength(0)
  })

  it("rejects a checklist item that does not belong to the link's case", async () => {
    const store = new MemoryPortalStore({
      item: checklistItem({ id: "item-1", case_id: "case-other" }),
    })

    const error = await handlePortalUpload({
      rawToken: TOKEN,
      itemId: "item-1",
      files: [pdfFile()],
      deps: { store, uploadFile, limits: LIMITS, now: NOW },
    }).then(
      () => null,
      (candidate: unknown) => candidate
    )

    expect(isAppError(error)).toBe(true)
    if (isAppError(error)) expect(error.code).toBe("VALIDATION_ERROR")
    expect(uploadFile).not.toHaveBeenCalled()
  })

  it("returns a duplicate rejection without storing a file or resetting an approved item", async () => {
    const file = pdfFile()
    const existing: DocumentRow = {
      id: "doc-existing",
      case_id: "case-1",
      filename: "already-uploaded.pdf",
      mime_type: "application/pdf",
      storage_path: "owner-1/case-1/doc-existing.pdf",
      file_sha256: sha256Hex(file.buffer),
      page_count: 1,
      status: "queued",
      error_code: null,
      error_message: null,
      extraction_run_id: null,
      checklist_item_id: "item-1",
      upload_source: "client",
      created_at: "2026-12-20T09:30:00.000Z",
      updated_at: "2026-12-20T09:30:00.000Z",
    }
    const store = new MemoryPortalStore({
      item: checklistItem({
        status: "approved",
        approved_at: "2026-12-20T09:45:00.000Z",
      }),
      documents: [existing],
    })

    const result = await handlePortalUpload({
      rawToken: TOKEN,
      itemId: "item-1",
      files: [file],
      deps: { store, uploadFile, limits: LIMITS, now: NOW },
    })

    expect(result.documents).toEqual([])
    expect(result.rejected).toEqual([
      expect.objectContaining({
        filename: "passport.pdf",
        code: "DUPLICATE_DOCUMENT",
        existingDocumentId: "doc-existing",
      }),
    ])
    expect(uploadFile).not.toHaveBeenCalled()
    expect(store.item.status).toBe("approved")
    expect(store.events).toHaveLength(0)
  })

  it("stores a valid client upload, returns an approved item to received, and records an audit event", async () => {
    const file = pdfFile()
    const store = new MemoryPortalStore({
      item: checklistItem({
        status: "approved",
        approved_at: "2026-12-20T09:45:00.000Z",
      }),
    })

    const result = await handlePortalUpload({
      rawToken: TOKEN,
      itemId: "item-1",
      files: [file],
      deps: { store, uploadFile, limits: LIMITS, now: NOW },
    })

    expect(result.rejected).toEqual([])
    expect(result.documents).toHaveLength(1)
    expect(result.documents[0]).toMatchObject({
      case_id: "case-1",
      filename: "passport.pdf",
      checklist_item_id: "item-1",
      upload_source: "client",
      status: "queued",
    })
    expect(uploadFile).toHaveBeenCalledWith({
      path: expect.stringMatching(/^owner-1\/case-1\/[0-9a-f-]+\.pdf$/),
      buffer: file.buffer,
      contentType: "application/pdf",
    })
    expect(store.item.status).toBe("received")
    expect(store.item.approved_at).toBeNull()
    expect(store.touchedLinks).toEqual(["link-1"])
    expect(store.events).toEqual([
      expect.objectContaining({
        caseId: "case-1",
        eventType: "client_document_uploaded",
        actorId: null,
        payload: expect.objectContaining({
          documentId: result.documents[0]?.id,
          checklistItemId: "item-1",
          filename: "passport.pdf",
        }),
      }),
    ])
  })
})
