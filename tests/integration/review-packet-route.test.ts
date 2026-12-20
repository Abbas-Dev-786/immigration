import { strFromU8, unzipSync } from "fflate"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"
import type { CaseRow, DocumentRow } from "@/lib/supabase/database.types"

vi.mock("@/lib/auth", () => ({ requireCaseOwner: vi.fn() }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }))
vi.mock("@/lib/data/audit", () => ({ listAuditEvents: vi.fn() }))
vi.mock("@/lib/data/checklists", () => ({ listChecklistItems: vi.fn() }))
vi.mock("@/lib/data/document-versions", () => ({ listDocumentVersions: vi.fn() }))
vi.mock("@/lib/data/documents", () => ({ listDocuments: vi.fn() }))
vi.mock("@/lib/data/intakes", () => ({
  listIntakeAnswers: vi.fn(),
  listIntakeSessions: vi.fn(),
}))
vi.mock("@/lib/data/qa", () => ({ listQaFindings: vi.fn() }))
vi.mock("@/lib/data/red-team", () => ({ listRedTeamReviews: vi.fn() }))
vi.mock("@/lib/data/storage", () => ({ downloadDocumentObject: vi.fn() }))

import { requireCaseOwner } from "@/lib/auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { listAuditEvents } from "@/lib/data/audit"
import { listChecklistItems } from "@/lib/data/checklists"
import { listDocumentVersions } from "@/lib/data/document-versions"
import { listDocuments } from "@/lib/data/documents"
import { listIntakeAnswers, listIntakeSessions } from "@/lib/data/intakes"
import { listQaFindings } from "@/lib/data/qa"
import { listRedTeamReviews } from "@/lib/data/red-team"
import { downloadDocumentObject } from "@/lib/data/storage"
import { GET } from "@/app/api/cases/[caseId]/review-packet/route"

const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!
const USER = { id: "user-1", email: "consultant@example.test" } as const
const ADMIN = { name: "admin" } as never
const SUPABASE = { name: "rls" } as never

const CASE_ROW: CaseRow = {
  id: "case-1",
  owner_id: "user-1",
  title: "Asha — study permit",
  description: null,
  status: "review",
  is_synthetic: true,
  client_id: "client-1",
  template_key: playbook.templateKey,
  playbook_key: playbook.key,
  playbook_version: playbook.version,
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
}

const DOCUMENT: DocumentRow = {
  id: "doc-1",
  case_id: "case-1",
  filename: "passport.pdf",
  mime_type: "application/pdf",
  storage_path: "owner/case/doc-1.pdf",
  file_sha256: "a".repeat(64),
  page_count: 1,
  status: "completed",
  error_code: null,
  error_message: null,
  extraction_run_id: "run-1",
  checklist_item_id: "item-1",
  upload_source: "client",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:01:00.000Z",
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCaseOwner).mockResolvedValue({
    user: USER,
    supabase: SUPABASE,
    caseRow: CASE_ROW,
  })
  vi.mocked(createAdminClient).mockReturnValue(ADMIN)
  vi.mocked(listDocuments).mockResolvedValue([DOCUMENT])
  vi.mocked(listDocumentVersions).mockResolvedValue([])
  vi.mocked(listChecklistItems).mockResolvedValue([])
  vi.mocked(listQaFindings).mockResolvedValue([])
  vi.mocked(listAuditEvents).mockResolvedValue([])
  vi.mocked(listIntakeSessions).mockResolvedValue([])
  vi.mocked(listIntakeAnswers).mockResolvedValue([])
  vi.mocked(listRedTeamReviews).mockResolvedValue([])
  vi.mocked(downloadDocumentObject).mockResolvedValue(
    new TextEncoder().encode("original-pdf-bytes")
  )
})

describe("GET /api/cases/:id/review-packet", () => {
  it("returns a downloadable ZIP with original documents and reports", async () => {
    const response = await GET(
      new NextRequest("http://localhost/api/cases/case-1/review-packet"),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("application/zip")
    expect(response.headers.get("content-disposition")).toContain(
      'attachment; filename="identitygraph-review-packet-case-1.z'
    )
    expect(response.headers.get("x-review-packet-files")).toBe("1")
    expect(response.headers.get("x-review-packet-warnings")).toBe("0")

    const entries = unzipSync(new Uint8Array(await response.arrayBuffer()))
    const names = Object.keys(entries)
    expect(names).toEqual(
      expect.arrayContaining([
        "review-packet/README.md",
        "review-packet/reports/qa-report.md",
        "review-packet/reports/audit-trail.md",
        "review-packet/documents/originals/passport.pdf",
      ])
    )
    expect(
      strFromU8(entries["review-packet/documents/originals/passport.pdf"]!)
    ).toBe("original-pdf-bytes")
    expect(downloadDocumentObject).toHaveBeenCalledWith(
      ADMIN,
      "owner/case/doc-1.pdf"
    )
  })

  it("keeps the packet downloadable and records a warning when storage fails", async () => {
    vi.mocked(downloadDocumentObject).mockRejectedValue(new Error("missing"))
    const response = await GET(
      new NextRequest("http://localhost/api/cases/case-1/review-packet"),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("x-review-packet-files")).toBe("0")
    expect(response.headers.get("x-review-packet-warnings")).toBe("1")
    const entries = unzipSync(new Uint8Array(await response.arrayBuffer()))
    expect(strFromU8(entries["review-packet/manifest.json"]!)).toContain(
      "STORAGE_ERROR"
    )
  })
})
