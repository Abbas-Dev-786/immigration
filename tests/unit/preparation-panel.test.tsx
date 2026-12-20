// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type {
  DocumentRow,
  DocumentVersionRow,
} from "@/lib/supabase/database.types"

const { refreshMock, apiRequestMock, toastAddMock } = vi.hoisted(() => ({
  refreshMock: vi.fn(),
  apiRequestMock: vi.fn(),
  toastAddMock: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}))
vi.mock("@/lib/api-client", () => ({
  ApiClientError: class ApiClientError extends Error {
    readonly code = "VALIDATION_ERROR"
    readonly status = 400
  },
  apiRequest: apiRequestMock,
}))
vi.mock("@/components/ui/toast", () => ({
  useToastManager: () => ({ add: toastAddMock }),
}))

import { PreparationPanel } from "@/components/preparation/preparation-panel"

const DOCUMENT: DocumentRow = {
  id: "doc-1",
  case_id: "case-1",
  filename: "bank-scan.pdf",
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
  metadata: {},
  created_by: "user-1",
  created_at: "2026-12-20T10:00:00.000Z",
}

beforeEach(() => {
  vi.clearAllMocks()
  apiRequestMock.mockResolvedValue({
    documentsProcessed: 1,
    versionsCreated: 1,
    packagesCreated: 0,
    errors: [],
  })
})

afterEach(() => cleanup())

describe("PreparationPanel", () => {
  it("shows derived versions, their source document, and a manifest link", () => {
    render(
      <PreparationPanel
        caseId="case-1"
        documents={[DOCUMENT]}
        versions={[VERSION]}
      />
    )

    expect(screen.getByText("File preparation")).toBeVisible()
    expect(screen.getByText(VERSION.filename)).toBeVisible()
    expect(screen.getByText(/bank-scan\.pdf/)).toBeVisible()
    expect(
      screen.getByRole("link", { name: /Download manifest/i })
    ).toHaveAttribute("href", "/api/cases/case-1/prepared-manifest?format=md")
    expect(
      screen.getByRole("link", { name: `Open ${VERSION.filename}` })
    ).toHaveAttribute(
      "href",
      "/api/cases/case-1/document-versions/version-1/file"
    )
  })

  it("runs deterministic preparation and refreshes the case", async () => {
    render(
      <PreparationPanel
        caseId="case-1"
        documents={[DOCUMENT]}
        versions={[VERSION]}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Prepare files" }))

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        "/api/cases/case-1/documents/prepare",
        { method: "POST" }
      )
    })
    expect(refreshMock).toHaveBeenCalled()
  })
})
