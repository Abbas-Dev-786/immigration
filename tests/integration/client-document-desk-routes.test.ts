import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

import { AppError } from "@/lib/errors"
import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"
import type {
  CaseRow,
  ChecklistItemRow,
  ClientRow,
  UploadLinkRow,
} from "@/lib/supabase/database.types"

vi.mock("@/lib/auth", () => ({
  requireUser: vi.fn(),
  requireCaseOwner: vi.fn(),
}))

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(),
}))

vi.mock("@/lib/data/clients", () => ({
  createClient: vi.fn(),
}))

vi.mock("@/lib/data/cases", () => ({
  countActiveCases: vi.fn(),
  createCase: vi.fn(),
  listCases: vi.fn(),
}))

vi.mock("@/lib/data/checklists", () => ({
  createChecklistFromTemplate: vi.fn(),
  listChecklistItems: vi.fn(),
  insertChecklistItem: vi.fn(),
  getChecklistItemById: vi.fn(),
  updateChecklistItem: vi.fn(),
  countDocumentsForChecklistItem: vi.fn(),
  recalculateChecklistItemStatus: vi.fn(),
}))

vi.mock("@/lib/data/documents", () => ({
  getDocumentById: vi.fn(),
  deleteDocument: vi.fn(),
}))

vi.mock("@/lib/data/storage", () => ({
  removeDocumentObject: vi.fn(),
}))

vi.mock("@/lib/data/upload-links", () => ({
  createUploadLink: vi.fn(),
}))

vi.mock("@/lib/audit", () => ({
  appendCaseEvent: vi.fn(),
}))

import { requireCaseOwner, requireUser } from "@/lib/auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient as createClientRecord } from "@/lib/data/clients"
import { countActiveCases, createCase } from "@/lib/data/cases"
import {
  countDocumentsForChecklistItem,
  createChecklistFromTemplate,
  getChecklistItemById,
  insertChecklistItem,
  listChecklistItems,
  updateChecklistItem,
  recalculateChecklistItemStatus,
} from "@/lib/data/checklists"
import { deleteDocument, getDocumentById } from "@/lib/data/documents"
import { removeDocumentObject } from "@/lib/data/storage"
import { createUploadLink } from "@/lib/data/upload-links"
import { appendCaseEvent } from "@/lib/audit"
import { POST as createCaseRoute } from "@/app/api/cases/route"
import { POST as addChecklistItemRoute } from "@/app/api/cases/[caseId]/checklist/route"
import { PATCH as updateChecklistItemRoute } from "@/app/api/cases/[caseId]/checklist/[itemId]/route"
import { POST as createPortalLinkRoute } from "@/app/api/cases/[caseId]/portal-link/route"
import { DELETE as deleteDocumentRoute } from "@/app/api/cases/[caseId]/documents/[documentId]/route"

const requireUserMock = vi.mocked(requireUser)
const requireCaseOwnerMock = vi.mocked(requireCaseOwner)
const createAdminClientMock = vi.mocked(createAdminClient)
const createClientRecordMock = vi.mocked(createClientRecord)
const countActiveCasesMock = vi.mocked(countActiveCases)
const createCaseMock = vi.mocked(createCase)
const createChecklistFromTemplateMock = vi.mocked(createChecklistFromTemplate)
const listChecklistItemsMock = vi.mocked(listChecklistItems)
const insertChecklistItemMock = vi.mocked(insertChecklistItem)
const getChecklistItemByIdMock = vi.mocked(getChecklistItemById)
const updateChecklistItemMock = vi.mocked(updateChecklistItem)
const countDocumentsForChecklistItemMock = vi.mocked(
  countDocumentsForChecklistItem
)
const recalculateChecklistItemStatusMock = vi.mocked(
  recalculateChecklistItemStatus
)
const getDocumentByIdMock = vi.mocked(getDocumentById)
const deleteDocumentMock = vi.mocked(deleteDocument)
const removeDocumentObjectMock = vi.mocked(removeDocumentObject)
const createUploadLinkMock = vi.mocked(createUploadLink)
const appendCaseEventMock = vi.mocked(appendCaseEvent)

const USER = { id: "user-1", email: "consultant@example.test" } as const
const ADMIN = { name: "admin-client" } as never
const SUPABASE = { name: "rls-client" } as never

const CLIENT: ClientRow = {
  id: "client-1",
  owner_id: "user-1",
  full_name: "Asha Verma",
  email: "asha@example.test",
  phone: "+91 99999 00000",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
}

const CASE_ROW: CaseRow = {
  id: "case-1",
  owner_id: "user-1",
  title: "Asha — study permit",
  description: "Client document packet",
  status: "draft",
  is_synthetic: true,
  client_id: "client-1",
  template_key: "canada-study-permit-starter",
  playbook_key: null,
  playbook_version: null,
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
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
    created_at: "2026-12-20T09:01:00.000Z",
    updated_at: "2026-12-20T09:01:00.000Z",
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  requireUserMock.mockResolvedValue(USER)
  requireCaseOwnerMock.mockResolvedValue({
    user: USER,
    supabase: SUPABASE,
    caseRow: CASE_ROW,
  })
  createAdminClientMock.mockReturnValue(ADMIN)
  createClientRecordMock.mockResolvedValue(CLIENT)
  countActiveCasesMock.mockResolvedValue(0)
  createCaseMock.mockResolvedValue(CASE_ROW)
  createChecklistFromTemplateMock.mockResolvedValue([checklistItem()])
  countDocumentsForChecklistItemMock.mockResolvedValue(0)
  appendCaseEventMock.mockResolvedValue(undefined)
})

describe("POST /api/cases with client and checklist template", () => {
  it("creates the client, links the case, and snapshots the checklist", async () => {
    const request = new NextRequest("http://localhost/api/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Asha — study permit",
        description: "Client document packet",
        client_name: "Asha Verma",
        client_email: "asha@example.test",
        client_phone: "+91 99999 00000",
        template_key: "canada-study-permit-starter",
        playbook_key: null,
      }),
    })

    const response = await createCaseRoute(request)

    expect(response.status).toBe(201)
    expect(createClientRecordMock).toHaveBeenCalledWith(ADMIN, "user-1", {
      fullName: "Asha Verma",
      email: "asha@example.test",
      phone: "+91 99999 00000",
    })
    expect(createCaseMock).toHaveBeenCalledWith(ADMIN, "user-1", {
      title: "Asha — study permit",
      description: "Client document packet",
      clientId: "client-1",
      templateKey: "canada-study-permit-starter",
      playbookKey: null,
      playbookVersion: null,
    })
    expect(createChecklistFromTemplateMock).toHaveBeenCalledWith(
      ADMIN,
      "case-1",
      "canada-study-permit-starter"
    )
    expect(appendCaseEventMock).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({
        caseId: "case-1",
        eventType: "case_created",
        actorId: "user-1",
      })
    )
  })
})

describe("POST /api/cases with a starter playbook", () => {
  it("snapshots the playbook key/version and derives its checklist template", async () => {
    const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!
    createCaseMock.mockResolvedValue({
      ...CASE_ROW,
      template_key: playbook.templateKey,
      playbook_key: playbook.key,
      playbook_version: playbook.version,
    })

    const response = await createCaseRoute(
      new NextRequest("http://localhost/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Asha — study permit",
          description: "Client document packet",
          client_name: "Asha Verma",
          client_email: "asha@example.test",
          client_phone: "+91 99999 00000",
          playbook_key: playbook.key,
        }),
      })
    )

    expect(response.status).toBe(201)
    expect(createCaseMock).toHaveBeenCalledWith(ADMIN, "user-1", {
      title: "Asha — study permit",
      description: "Client document packet",
      clientId: "client-1",
      templateKey: playbook.templateKey,
      playbookKey: playbook.key,
      playbookVersion: playbook.version,
    })
    expect(createChecklistFromTemplateMock).toHaveBeenCalledWith(
      ADMIN,
      "case-1",
      playbook.templateKey
    )
  })
})

describe("consultant checklist endpoints", () => {
  it("adds a custom checklist item after the existing items", async () => {
    listChecklistItemsMock.mockResolvedValue([
      checklistItem({ id: "item-1", sort_order: 0 }),
      checklistItem({ id: "item-2", sort_order: 4 }),
    ])
    insertChecklistItemMock.mockResolvedValue(
      checklistItem({
        id: "item-3",
        title: "Police clearance certificate",
        description: "Current clearance certificate.",
        sort_order: 5,
      })
    )

    const response = await addChecklistItemRoute(
      new NextRequest("http://localhost/api/cases/case-1/checklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Police clearance certificate",
          description: "Current clearance certificate.",
          required: true,
        }),
      }),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(201)
    expect(insertChecklistItemMock).toHaveBeenCalledWith(ADMIN, {
      case_id: "case-1",
      title: "Police clearance certificate",
      description: "Current clearance certificate.",
      category: "other",
      required: true,
      status: "missing",
      sort_order: 5,
      single_package: false,
    })
    expect(appendCaseEventMock).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({
        caseId: "case-1",
        eventType: "checklist_item_created",
      })
    )
  })

  it("does not allow a foreign owner to add a checklist item", async () => {
    requireCaseOwnerMock.mockRejectedValue(new AppError("NOT_FOUND"))

    const response = await addChecklistItemRoute(
      new NextRequest("http://localhost/api/cases/case-1/checklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Extra document" }),
      }),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(404)
    expect(insertChecklistItemMock).not.toHaveBeenCalled()
  })

  it("refuses to approve a checklist item with no uploaded documents", async () => {
    getChecklistItemByIdMock.mockResolvedValue(
      checklistItem({ status: "missing" })
    )

    const response = await updateChecklistItemRoute(
      new NextRequest("http://localhost/api/cases/case-1/checklist/item-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      }),
      { params: Promise.resolve({ caseId: "case-1", itemId: "item-1" }) }
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    })
    expect(updateChecklistItemMock).not.toHaveBeenCalled()
  })

  it("approves a received checklist item and records an audit event", async () => {
    getChecklistItemByIdMock.mockResolvedValue(
      checklistItem({ status: "received" })
    )
    countDocumentsForChecklistItemMock.mockResolvedValue(1)
    updateChecklistItemMock.mockResolvedValue(
      checklistItem({
        status: "approved",
        approved_at: "2026-12-20T10:00:00.000Z",
        consultant_note: "Clear copy.",
      })
    )

    const response = await updateChecklistItemRoute(
      new NextRequest("http://localhost/api/cases/case-1/checklist/item-1", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve", note: "Clear copy." }),
      }),
      { params: Promise.resolve({ caseId: "case-1", itemId: "item-1" }) }
    )

    expect(response.status).toBe(200)
    expect(updateChecklistItemMock).toHaveBeenCalledWith(ADMIN, "item-1", {
      status: "approved",
      approved_at: expect.any(String),
      consultant_note: "Clear copy.",
    })
    expect(appendCaseEventMock).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({
        caseId: "case-1",
        eventType: "checklist_item_approved",
      })
    )
  })
})

describe("POST /api/cases/:id/portal-link", () => {
  it("returns the one-time portal path while persisting only the link hash", async () => {
    const link: UploadLinkRow = {
      id: "link-1",
      case_id: "case-1",
      token_hash: "a".repeat(64),
      expires_at: "2027-01-03T10:00:00.000Z",
      revoked_at: null,
      created_by: "user-1",
      last_used_at: null,
      created_at: "2026-12-20T10:00:00.000Z",
    }
    createUploadLinkMock.mockResolvedValue({
      link,
      token: "one-time-secret-token",
      path: "/upload/one-time-secret-token",
    })

    const response = await createPortalLinkRoute(
      new NextRequest("http://localhost/api/cases/case-1/portal-link", {
        method: "POST",
      }),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toEqual({
      path: "/upload/one-time-secret-token",
      expiresAt: "2027-01-03T10:00:00.000Z",
    })
    expect(createUploadLinkMock).toHaveBeenCalledWith(ADMIN, {
      caseId: "case-1",
      createdBy: "user-1",
    })
    expect(appendCaseEventMock).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({
        caseId: "case-1",
        eventType: "portal_link_created",
      })
    )
    const eventPayload = appendCaseEventMock.mock.calls[0]?.[1].payload
    expect(eventPayload).not.toHaveProperty("token")
    expect(eventPayload).not.toHaveProperty("tokenHash")
  })
})

describe("DELETE /api/cases/:id/documents/:documentId checklist sync", () => {
  it("recalculates the checklist item after deleting its last document", async () => {
    getDocumentByIdMock.mockResolvedValue({
      id: "doc-1",
      case_id: "case-1",
      filename: "passport.pdf",
      mime_type: "application/pdf",
      storage_path: "user-1/case-1/doc-1.pdf",
      file_sha256: "a".repeat(64),
      page_count: 1,
      status: "queued",
      error_code: null,
      error_message: null,
      extraction_run_id: null,
      checklist_item_id: "item-1",
      upload_source: "client",
      created_at: "2026-12-20T09:00:00.000Z",
      updated_at: "2026-12-20T09:00:00.000Z",
    })
    removeDocumentObjectMock.mockResolvedValue(undefined)
    deleteDocumentMock.mockResolvedValue(undefined)
    recalculateChecklistItemStatusMock.mockResolvedValue(
      checklistItem({ status: "missing", approved_at: null })
    )

    const response = await deleteDocumentRoute(
      new NextRequest("http://localhost/api/cases/case-1/documents/doc-1", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ caseId: "case-1", documentId: "doc-1" }) }
    )

    expect(response.status).toBe(204)
    expect(removeDocumentObjectMock).toHaveBeenCalledWith(
      ADMIN,
      "user-1/case-1/doc-1.pdf"
    )
    expect(deleteDocumentMock).toHaveBeenCalledWith(ADMIN, "doc-1")
    expect(recalculateChecklistItemStatusMock).toHaveBeenCalledWith(
      ADMIN,
      "item-1"
    )
    expect(appendCaseEventMock).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({ eventType: "document_deleted" })
    )
  })
})
