import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

import type {
  CaseRow,
  ChecklistItemRow,
  DocumentRow,
  UploadLinkRow,
} from "@/lib/supabase/database.types"

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }))

vi.mock("@/lib/data/upload-links", () => ({
  getActiveUploadLink: vi.fn(),
  touchUploadLink: vi.fn(),
}))
vi.mock("@/lib/data/cases", () => ({ getCaseById: vi.fn() }))
vi.mock("@/lib/data/checklists", () => ({
  getChecklistItemById: vi.fn(),
  markChecklistItemReceived: vi.fn(),
}))
vi.mock("@/lib/data/documents", () => ({
  listDocuments: vi.fn(),
  insertDocument: vi.fn(),
}))
vi.mock("@/lib/data/storage", () => ({
  uploadDocumentObject: vi.fn(),
  removeDocumentObject: vi.fn(),
  documentStoragePath: (
    ownerId: string,
    caseId: string,
    documentId: string,
    extension: string
  ) => `${ownerId}/${caseId}/${documentId}.${extension}`,
}))
vi.mock("@/lib/audit", () => ({ appendCaseEvent: vi.fn() }))

import { createAdminClient } from "@/lib/supabase/admin"
import { getCaseById } from "@/lib/data/cases"
import {
  getChecklistItemById,
  markChecklistItemReceived,
} from "@/lib/data/checklists"
import { insertDocument, listDocuments } from "@/lib/data/documents"
import { uploadDocumentObject } from "@/lib/data/storage"
import { getActiveUploadLink, touchUploadLink } from "@/lib/data/upload-links"
import { appendCaseEvent } from "@/lib/audit"
import { POST } from "@/app/api/upload/[token]/documents/route"

const createAdminClientMock = vi.mocked(createAdminClient)
const getCaseByIdMock = vi.mocked(getCaseById)
const getChecklistItemByIdMock = vi.mocked(getChecklistItemById)
const markChecklistItemReceivedMock = vi.mocked(markChecklistItemReceived)
const listDocumentsMock = vi.mocked(listDocuments)
const insertDocumentMock = vi.mocked(insertDocument)
const uploadDocumentObjectMock = vi.mocked(uploadDocumentObject)
const getActiveUploadLinkMock = vi.mocked(getActiveUploadLink)
const touchUploadLinkMock = vi.mocked(touchUploadLink)
const appendCaseEventMock = vi.mocked(appendCaseEvent)

const ADMIN = { name: "admin-client" } as never
const TOKEN = "a".repeat(43)

const CASE_ROW: CaseRow = {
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

const ITEM: ChecklistItemRow = {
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
}

function uploadRequest(token = TOKEN): NextRequest {
  const form = new FormData()
  form.append("checklist_item_id", "item-1")
  form.append(
    "files",
    new File(
      [new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n")],
      "passport.pdf",
      {
        type: "application/pdf",
      }
    )
  )
  return new NextRequest(`http://localhost/api/upload/${token}/documents`, {
    method: "POST",
    body: form,
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  createAdminClientMock.mockReturnValue(ADMIN)
  getActiveUploadLinkMock.mockResolvedValue(LINK)
  getCaseByIdMock.mockResolvedValue(CASE_ROW)
  getChecklistItemByIdMock.mockResolvedValue(ITEM)
  listDocumentsMock.mockResolvedValue([])
  uploadDocumentObjectMock.mockResolvedValue(undefined)
  insertDocumentMock.mockImplementation(async (admin, input) => {
    void admin
    return {
      id: input.id ?? "doc-1",
      case_id: input.case_id,
      filename: input.filename,
      mime_type: input.mime_type,
      storage_path: input.storage_path,
      file_sha256: input.file_sha256,
      page_count: input.page_count ?? null,
      status: input.status ?? "queued",
      error_code: null,
      error_message: null,
      extraction_run_id: null,
      checklist_item_id: input.checklist_item_id ?? null,
      upload_source: input.upload_source ?? "consultant",
      created_at: "2026-12-20T10:00:00.000Z",
      updated_at: "2026-12-20T10:00:00.000Z",
    } satisfies DocumentRow
  })
  markChecklistItemReceivedMock.mockResolvedValue({
    ...ITEM,
    status: "received",
  })
  touchUploadLinkMock.mockResolvedValue(undefined)
  appendCaseEventMock.mockResolvedValue(undefined)
})

describe("POST /api/upload/[token]/documents", () => {
  it("stores a client upload for the token's case and checklist item", async () => {
    const response = await POST(uploadRequest(), {
      params: Promise.resolve({ token: TOKEN }),
    })

    expect(response.status).toBe(201)
    const body = (await response.json()) as {
      documents: DocumentRow[]
      rejected: unknown[]
    }
    expect(body.rejected).toEqual([])
    expect(body.documents[0]).toMatchObject({
      case_id: "case-1",
      filename: "passport.pdf",
      checklist_item_id: "item-1",
      upload_source: "client",
    })
    expect(getActiveUploadLinkMock).toHaveBeenCalledWith(
      ADMIN,
      TOKEN,
      expect.any(Date)
    )
    expect(uploadDocumentObjectMock).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({ contentType: "application/pdf" })
    )
    expect(markChecklistItemReceivedMock).toHaveBeenCalledWith(ADMIN, "item-1")
    expect(appendCaseEventMock).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({ eventType: "client_document_uploaded" })
    )
  })

  it("returns 404 for an expired, revoked, or unknown token before parsing files", async () => {
    getActiveUploadLinkMock.mockResolvedValue(null)

    const response = await POST(uploadRequest("b".repeat(43)), {
      params: Promise.resolve({ token: "b".repeat(43) }),
    })

    expect(response.status).toBe(404)
    expect(uploadDocumentObjectMock).not.toHaveBeenCalled()
    expect(insertDocumentMock).not.toHaveBeenCalled()
  })
})
