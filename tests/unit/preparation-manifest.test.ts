import { describe, expect, it } from "vitest"

import {
  buildPreparationManifest,
  renderPreparationManifestMarkdown,
} from "@/lib/preparation/manifest"
import type {
  DocumentRow,
  DocumentVersionRow,
} from "@/lib/supabase/database.types"

const SOURCE: DocumentRow = {
  id: "doc-1",
  case_id: "case-1",
  filename: "bank scan.pdf",
  mime_type: "application/pdf",
  storage_path: "owner-1/case-1/doc-1.pdf",
  file_sha256: "a".repeat(64),
  page_count: 2,
  status: "completed",
  error_code: null,
  error_message: null,
  extraction_run_id: null,
  checklist_item_id: "item-1",
  upload_source: "client",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
}

const VERSION: DocumentVersionRow = {
  id: "version-1",
  case_id: "case-1",
  source_document_id: "doc-1",
  checklist_item_id: "item-1",
  kind: "normalized",
  filename: "01-bank-statements__bank-scan-v1.pdf",
  storage_path:
    "owner-1/case-1/prepared/normalized/01-bank-statements__bank-scan-v1.pdf",
  mime_type: "application/pdf",
  size_bytes: 123456,
  page_count: 2,
  sha256: "b".repeat(64),
  preparation_version: "prep_v1",
  metadata: { rasterized: false },
  created_by: "user-1",
  created_at: "2026-12-20T10:00:00.000Z",
}

describe("preparation manifest", () => {
  it("maps every derived version back to its immutable source", () => {
    const manifest = buildPreparationManifest({
      caseTitle: "Asha — study permit",
      generatedAt: "2026-12-20T10:05:00.000Z",
      documents: [SOURCE],
      versions: [VERSION],
    })

    expect(manifest).toMatchObject({
      caseTitle: "Asha — study permit",
      generatedAt: "2026-12-20T10:05:00.000Z",
      versions: [
        expect.objectContaining({
          id: "version-1",
          filename: VERSION.filename,
          sourceDocumentId: "doc-1",
          sourceFilename: "bank scan.pdf",
          kind: "normalized",
          sizeBytes: 123456,
          pageCount: 2,
        }),
      ],
    })
  })

  it("renders a traceable Markdown manifest with a non-legal-audit disclaimer", () => {
    const manifest = buildPreparationManifest({
      caseTitle: "Asha — study permit",
      generatedAt: "2026-12-20T10:05:00.000Z",
      documents: [SOURCE],
      versions: [VERSION],
    })
    const markdown = renderPreparationManifestMarkdown(manifest)

    expect(markdown).toContain("# Prepared document manifest")
    expect(markdown).toContain("bank scan.pdf")
    expect(markdown).toContain("01-bank-statements\\_\\_bank-scan-v1.pdf")
    expect(markdown).toContain("Original uploads remain unchanged")
    expect(markdown).toContain("not legal advice or an approval assessment")
  })
})
