// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DocumentRail } from "@/components/workspace/document-rail"
import type { DocumentRow } from "@/lib/types"

const { apiRequestMock, refreshMock, toastAddMock, TestApiClientError } =
  vi.hoisted(() => {
    class TestApiClientError extends Error {
      constructor(
        message: string,
        readonly code: string,
        readonly status: number
      ) {
        super(message)
        this.name = "ApiClientError"
      }
    }

    return {
      apiRequestMock: vi.fn(),
      refreshMock: vi.fn(),
      toastAddMock: vi.fn(),
      TestApiClientError,
    }
  })

vi.mock("@/lib/api-client", () => ({
  ApiClientError: TestApiClientError,
  apiRequest: apiRequestMock,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}))

vi.mock("@/components/ui/toast", () => ({
  useToastManager: () => ({ add: toastAddMock }),
}))

function documentRow(overrides: Partial<DocumentRow> = {}): DocumentRow {
  return {
    id: "document-1",
    case_id: "case-1",
    filename: "D1-passport-extract.pdf",
    mime_type: "application/pdf",
    storage_path: "documents/document-1.pdf",
    file_sha256: "sha256",
    page_count: 3,
    status: "queued",
    error_code: null,
    error_message: null,
    extraction_run_id: null,
    checklist_item_id: null,
    upload_source: "consultant",
    created_at: "2026-12-18T00:00:00.000Z",
    updated_at: "2026-12-18T00:00:00.000Z",
    ...overrides,
  }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("DocumentRail", () => {
  it("shows an accessible empty state", () => {
    render(<DocumentRail caseId="case-1" documents={[]} />)

    expect(screen.getByText("No documents yet")).toBeVisible()
    expect(screen.getByText("0 files")).toBeVisible()
    expect(
      screen.getByText(
        "Upload a synthetic PDF, TXT, PNG, or JPG file. Files are validated by content, not extension."
      )
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Upload documents" })
    ).toBeEnabled()
  })

  it("renders compact rows with friendly metadata, text statuses, and actions", () => {
    const documents = [
      documentRow(),
      documentRow({
        id: "document-2",
        filename: "D7-second-passport.png",
        mime_type: "image/png",
        page_count: null,
        status: "processing",
      }),
      documentRow({
        id: "document-3",
        filename: "D8-supporting-statement.txt",
        mime_type: "text/plain",
        page_count: 1,
        status: "completed",
      }),
      documentRow({
        id: "document-4",
        filename: "D4-travel-record.txt",
        mime_type: "text/plain",
        page_count: null,
        status: "failed",
        error_message: "Model response could not be parsed.",
      }),
    ]

    render(<DocumentRail caseId="case-1" documents={documents} />)

    expect(screen.getByText("4 files")).toBeVisible()
    const list = screen.getByRole("list", { name: "Case documents" })
    expect(within(list).getAllByRole("listitem")).toHaveLength(4)

    expect(screen.getByText("PDF · 3 pages")).toBeVisible()
    expect(screen.getByText("PNG · pages pending")).toBeVisible()
    expect(screen.getByText("TXT · page count unavailable")).toBeVisible()

    expect(screen.getByText("Queued")).toBeVisible()
    expect(screen.getByText("Processing")).toBeVisible()
    expect(screen.getByText("Completed")).toBeVisible()
    expect(screen.getByText("Failed")).toBeVisible()

    expect(
      screen.getByRole("link", { name: "Open D1-passport-extract.pdf" })
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Remove D1-passport-extract.pdf" })
    ).toBeVisible()
    expect(
      screen.queryByRole("button", {
        name: "Remove D8-supporting-statement.txt",
      })
    ).not.toBeInTheDocument()
    expect(
      screen.getByText("Model response could not be parsed.")
    ).toBeVisible()
  })

  it("protects long filenames and errors from horizontal overflow", () => {
    const longFilename =
      "document-name-with-a-deliberately-long-unbroken-upload-identifier-20261218.pdf"
    const longError =
      "model-error-with-a-deliberately-long-unbroken-token-that-must-not-overflow-the-row"

    render(
      <DocumentRail
        caseId="case-1"
        documents={[
          documentRow({
            filename: longFilename,
            status: "failed",
            error_message: longError,
          }),
        ]}
      />
    )

    const filename = screen.getByText(longFilename)
    expect(filename).toHaveClass("min-w-0", "truncate")
    expect(filename).toHaveAttribute("title", longFilename)

    const error = screen.getByText(longError)
    expect(error).toHaveClass("break-words")
  })

  it("uses AA-safe contrast treatments for extraction errors and remove actions", () => {
    render(
      <DocumentRail
        caseId="case-1"
        documents={[
          documentRow({
            status: "failed",
            error_message: "Extraction failed.",
          }),
        ]}
      />
    )

    const errorNotice = screen.getByText("Extraction failed.").closest("p")
    expect(errorNotice).toHaveClass("text-foreground")
    expect(errorNotice).not.toHaveClass("text-destructive")

    const removeButton = screen.getByRole("button", {
      name: "Remove D1-passport-extract.pdf",
    })
    expect(removeButton).toHaveClass(
      "text-foreground",
      "hover:bg-muted",
      "hover:text-foreground"
    )
    expect(removeButton).not.toHaveClass(
      "text-destructive",
      "hover:bg-destructive/10"
    )
  })

  it("shows an explicit upload state while files are uploading", () => {
    apiRequestMock.mockImplementation(() => new Promise(() => undefined))
    render(<DocumentRail caseId="case-1" documents={[]} />)

    const input = screen.getByLabelText("Upload documents")
    const file = new File(["synthetic document"], "new-record.pdf", {
      type: "application/pdf",
    })
    fireEvent.change(input, { target: { files: [file] } })

    const uploadingButton = screen.getByRole("button", {
      name: "Uploading files…",
    })
    expect(uploadingButton).toBeDisabled()
    expect(uploadingButton).toHaveAttribute("aria-busy", "true")
    expect(
      screen.getByRole("status", { name: "Document upload status" })
    ).toHaveTextContent("Uploading selected files…")
  })

  it("preserves upload behavior and refreshes after success", async () => {
    apiRequestMock.mockResolvedValueOnce({
      documents: [documentRow()],
      rejected: [],
    })
    render(<DocumentRail caseId="case-1" documents={[]} />)

    const input = screen.getByLabelText("Upload documents")
    const file = new File(["synthetic document"], "new-record.pdf", {
      type: "application/pdf",
    })
    fireEvent.change(input, { target: { files: [file] } })

    await waitFor(() => expect(apiRequestMock).toHaveBeenCalledTimes(1))
    expect(apiRequestMock).toHaveBeenCalledWith("/api/cases/case-1/documents", {
      method: "POST",
      body: expect.any(FormData),
    })
    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1))
    expect(toastAddMock).toHaveBeenCalledWith({
      title: "Uploaded 1 document",
      type: "success",
    })
  })

  it("preserves remove behavior for documents that have not completed", async () => {
    apiRequestMock.mockResolvedValueOnce(undefined)
    render(
      <DocumentRail
        caseId="case-1"
        documents={[documentRow({ status: "queued" })]}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Remove D1-passport-extract.pdf" })
    )

    await waitFor(() => expect(apiRequestMock).toHaveBeenCalledTimes(1))
    expect(apiRequestMock).toHaveBeenCalledWith(
      "/api/cases/case-1/documents/document-1",
      { method: "DELETE" }
    )
    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1))
    expect(toastAddMock).toHaveBeenCalledWith({
      title: "Document removed",
      type: "success",
    })
  })
})
