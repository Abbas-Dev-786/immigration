import { PDFDocument } from "pdf-lib"
import { describe, expect, it } from "vitest"

import type { AppendCaseEventInput } from "@/lib/audit"
import {
  prepareCaseDocuments,
  type PreparationStore,
  type PreparationStorage,
} from "@/lib/preparation/service"
import type {
  ChecklistItemRow,
  DocumentRow,
  DocumentVersionInsert,
  DocumentVersionRow,
} from "@/lib/supabase/database.types"

async function pdfPages(count: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  for (let index = 0; index < count; index += 1) {
    const page = pdf.addPage([300, 400])
    page.drawText(`Page ${String(index + 1)}`, { x: 30, y: 350, size: 14 })
  }
  return pdf.save()
}

function document(
  id: string,
  filename: string,
  mimeType: string,
  checklistItemId: string | null,
  status: DocumentRow["status"] = "queued"
): DocumentRow {
  return {
    id,
    case_id: "case-1",
    filename,
    mime_type: mimeType,
    storage_path: `owner-1/case-1/${id}`,
    file_sha256: "a".repeat(64),
    page_count: null,
    status,
    error_code: null,
    error_message: null,
    extraction_run_id: null,
    checklist_item_id: checklistItemId,
    upload_source: "client",
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:00:00.000Z",
  }
}

function item(
  id: string,
  title: string,
  sortOrder: number,
  singlePackage = false
): ChecklistItemRow {
  return {
    id,
    case_id: "case-1",
    title,
    description: null,
    category: "other",
    required: true,
    status: "received",
    sort_order: sortOrder,
    single_package: singlePackage,
    consultant_note: null,
    approved_at: null,
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:00:00.000Z",
  }
}

class MemoryPreparationStore implements PreparationStore {
  versions: DocumentVersionRow[] = []
  events: AppendCaseEventInput[] = []
  private counter = 0

  constructor(
    readonly documents: DocumentRow[],
    readonly checklistItems: ChecklistItemRow[]
  ) {}

  async listDocuments(caseId: string) {
    return this.documents.filter((entry) => entry.case_id === caseId)
  }
  async listChecklistItems(caseId: string) {
    return this.checklistItems.filter((entry) => entry.case_id === caseId)
  }
  async listVersions(caseId: string) {
    return this.versions.filter((entry) => entry.case_id === caseId)
  }
  async deleteVersions(caseId: string) {
    this.versions = this.versions.filter((entry) => entry.case_id !== caseId)
  }
  async insertVersion(
    input: DocumentVersionInsert
  ): Promise<DocumentVersionRow> {
    this.counter += 1
    const row: DocumentVersionRow = {
      id: input.id ?? `version-${String(this.counter)}`,
      case_id: input.case_id,
      source_document_id: input.source_document_id ?? null,
      checklist_item_id: input.checklist_item_id ?? null,
      kind: input.kind,
      filename: input.filename,
      storage_path: input.storage_path,
      mime_type: input.mime_type,
      size_bytes: input.size_bytes,
      page_count: input.page_count ?? null,
      sha256: input.sha256,
      preparation_version: input.preparation_version,
      metadata: input.metadata ?? {},
      created_by: input.created_by ?? null,
      created_at: "2026-12-20T10:00:00.000Z",
    }
    this.versions.push(row)
    return row
  }
  async appendEvent(input: AppendCaseEventInput) {
    this.events.push(input)
  }
}

class MemoryPreparationStorage implements PreparationStorage {
  readonly objects = new Map<string, Uint8Array>()

  constructor(initial: Record<string, Uint8Array>) {
    for (const [key, value] of Object.entries(initial))
      this.objects.set(key, value)
  }
  async download(path: string) {
    const value = this.objects.get(path)
    if (value === undefined) throw new Error(`missing object ${path}`)
    return value
  }
  async upload(params: {
    path: string
    buffer: Uint8Array
    contentType: string
  }) {
    void params.contentType
    this.objects.set(params.path, params.buffer)
  }
  async removePrefix(prefix: string) {
    for (const key of [...this.objects.keys()]) {
      if (key.startsWith(prefix)) this.objects.delete(key)
    }
  }
}

async function fixture() {
  const scan1 = await pdfPages(3)
  const transcriptA = await pdfPages(1)
  const transcriptB = await pdfPages(1)
  const docs = [
    document("doc-1", "Passport scan.pdf", "application/pdf", "item-1"),
    document("doc-2", "Transcript A.pdf", "application/pdf", "item-2"),
    document("doc-3", "Transcript B.pdf", "application/pdf", "item-2"),
  ]
  const items = [
    item("item-1", "Passport bio page", 0),
    item("item-2", "Academic transcripts and certificates", 1, true),
  ]
  const store = new MemoryPreparationStore(docs, items)
  const storage = new MemoryPreparationStorage({
    "owner-1/case-1/doc-1": scan1,
    "owner-1/case-1/doc-2": transcriptA,
    "owner-1/case-1/doc-3": transcriptB,
  })
  return { store, storage, docs, items }
}

const CONFIG = {
  maxFileSizeBytes: 2 * 1024 * 1024,
  maxImageEdgePx: 1200,
  pagesPerPart: 2,
  preparationVersion: "prep_v1",
} as const

describe("prepareCaseDocuments", () => {
  it("creates deterministic normalized, split-page, and package versions without touching originals", async () => {
    const { store, storage } = await fixture()
    const originalKeys = [...storage.objects.keys()].sort()

    const summary = await prepareCaseDocuments({
      caseId: "case-1",
      ownerId: "owner-1",
      actorId: "user-1",
      deps: {
        store,
        storage,
        config: CONFIG,
        now: new Date("2026-12-20T10:00:00.000Z"),
      },
    })

    expect(summary.errors).toEqual([])
    expect(summary.versionsCreated).toBe(6)
    expect(summary.packagesCreated).toBe(1)
    expect(store.versions.map((version) => version.filename).sort()).toEqual(
      [
        "01-passport-bio-page__passport-scan-p1-2-v1.pdf",
        "01-passport-bio-page__passport-scan-p3-v1.pdf",
        "01-passport-bio-page__passport-scan-v1.pdf",
        "02-academic-transcripts-and-certificates__package-v1.pdf",
        "02-academic-transcripts-and-certificates__transcript-a-v1.pdf",
        "02-academic-transcripts-and-certificates__transcript-b-v1.pdf",
      ].sort()
    )
    expect(store.versions).toHaveLength(6)
    expect(summary.versionsCreated).toBe(6)
    expect(
      store.versions.find((version) => version.kind === "package")?.page_count
    ).toBe(2)
    expect(
      store.versions.every((version) =>
        version.storage_path.startsWith("owner-1/case-1/prepared/")
      )
    ).toBe(true)
    expect(originalKeys.every((key) => storage.objects.has(key))).toBe(true)
    expect(store.events).toEqual([
      expect.objectContaining({
        caseId: "case-1",
        eventType: "documents_prepared",
        actorId: "user-1",
      }),
    ])
  })

  it("is repeatable: a second run replaces derived rows and files without duplicates", async () => {
    const { store, storage } = await fixture()
    const deps = {
      store,
      storage,
      config: CONFIG,
      now: new Date("2026-12-20T10:00:00.000Z"),
    }

    await prepareCaseDocuments({
      caseId: "case-1",
      ownerId: "owner-1",
      actorId: "user-1",
      deps,
    })
    const firstNames = store.versions.map((version) => version.filename).sort()
    await prepareCaseDocuments({
      caseId: "case-1",
      ownerId: "owner-1",
      actorId: "user-1",
      deps,
    })

    expect(store.versions.map((version) => version.filename).sort()).toEqual(
      firstNames
    )
    expect(store.versions).toHaveLength(6)
    expect(
      [...storage.objects.keys()].filter((key) => key.includes("/prepared/"))
    ).toHaveLength(6)
  })

  it("isolates a corrupt source document and still prepares valid siblings", async () => {
    const { store, storage } = await fixture()
    store.documents.push(
      document("doc-bad", "broken.pdf", "application/pdf", "item-1")
    )
    storage.objects.set(
      "owner-1/case-1/doc-bad",
      new TextEncoder().encode("%PDF-1.7\nbroken\n%%EOF")
    )

    const summary = await prepareCaseDocuments({
      caseId: "case-1",
      ownerId: "owner-1",
      actorId: "user-1",
      deps: {
        store,
        storage,
        config: CONFIG,
        now: new Date("2026-12-20T10:00:00.000Z"),
      },
    })

    expect(summary.errors).toEqual([
      expect.objectContaining({ documentId: "doc-bad", code: "CORRUPT_PDF" }),
    ])
    expect(summary.versionsCreated).toBeGreaterThan(0)
    expect(
      store.versions.some((version) => version.source_document_id === "doc-bad")
    ).toBe(false)
  })
})
