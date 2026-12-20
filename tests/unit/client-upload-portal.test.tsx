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

import { ClientUploadPortal } from "@/components/portal/client-upload-portal"

const ITEMS = [
  {
    id: "item-1",
    title: "Passport bio page",
    description: "Clear passport identity page.",
    required: true,
    status: "missing" as const,
    documents: [],
  },
  {
    id: "item-2",
    title: "Bank statements",
    description: "Recent statements.",
    required: true,
    status: "received" as const,
    documents: [
      {
        id: "doc-1",
        filename: "bank-statement.pdf",
        status: "queued" as const,
        created_at: "2026-12-20T09:30:00.000Z",
      },
    ],
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  apiRequestMock.mockResolvedValue({
    documents: [
      {
        id: "doc-2",
        filename: "passport.pdf",
        status: "queued",
      },
    ],
    rejected: [],
  })
})

afterEach(() => {
  cleanup()
})

describe("ClientUploadPortal", () => {
  it("renders the case title, checklist instructions, and a clear no-approval boundary", () => {
    render(
      <ClientUploadPortal
        token="token-1"
        caseTitle="Asha — study permit"
        clientName="Asha Verma"
        items={ITEMS}
        maxFileSizeMb={10}
      />
    )

    expect(
      screen.getByRole("heading", { name: "Upload your documents" })
    ).toBeVisible()
    expect(screen.getByText("Asha — study permit")).toBeVisible()
    expect(screen.getByText("Prepared for Asha Verma")).toBeVisible()
    expect(screen.getByText("bank-statement.pdf")).toBeVisible()
    expect(screen.getByText("Missing")).toBeVisible()
    expect(screen.getByText("Received")).toBeVisible()
    expect(
      screen.getByText(/does not mean your application is approved/i)
    ).toBeVisible()
  })

  it("uploads a selected file to the specific checklist item and refreshes", async () => {
    render(
      <ClientUploadPortal
        token="token-1"
        caseTitle="Asha — study permit"
        clientName="Asha Verma"
        items={ITEMS}
        maxFileSizeMb={10}
      />
    )

    const file = new File(["%PDF-1.7 test"], "passport.pdf", {
      type: "application/pdf",
    })
    fireEvent.change(
      screen.getByLabelText("Upload files for Passport bio page"),
      {
        target: { files: [file] },
      }
    )

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledTimes(1)
    })
    const [url, init] = apiRequestMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("/api/upload/token-1/documents")
    expect(init.method).toBe("POST")
    expect(init.body).toBeInstanceOf(FormData)
    const formData = init.body as FormData
    expect(formData.get("checklist_item_id")).toBe("item-1")
    expect(formData.getAll("files")).toHaveLength(1)
    expect((formData.getAll("files")[0] as File).name).toBe("passport.pdf")
    expect(refreshMock).toHaveBeenCalled()
  })

  it("classifies mixed files, shows the suggestion, and uploads after confirmation", async () => {
    apiRequestMock.mockImplementation(async (input: string) => {
      if (input.endsWith("/classify")) {
        return {
          filename: "passport.pdf",
          status: "valid",
          suggestion: {
            checklistItemId: "item-1",
            title: "Passport bio page",
            confidence: 0.94,
            documentType: "passport",
            reason: "Contains passport number and identity page fields.",
          },
        }
      }
      return {
        documents: [
          { id: "doc-2", filename: "passport.pdf", status: "queued" },
        ],
        rejected: [],
      }
    })

    render(
      <ClientUploadPortal
        token="token-1"
        caseTitle="Asha — study permit"
        clientName="Asha Verma"
        items={ITEMS}
        maxFileSizeMb={10}
      />
    )

    const file = new File(["%PDF-1.7 test"], "passport.pdf", {
      type: "application/pdf",
    })
    fireEvent.change(screen.getByLabelText("Choose files for AI sorting"), {
      target: { files: [file] },
    })

    expect(await screen.findByText(/94% match/)).toBeVisible()
    expect(screen.getByLabelText("Upload to checklist item")).toHaveValue(
      "item-1"
    )
    fireEvent.click(screen.getByRole("button", { name: "Upload sorted files" }))

    await waitFor(() => {
      expect(
        apiRequestMock.mock.calls.some(
          ([input]) => input === "/api/upload/token-1/documents"
        )
      ).toBe(true)
    })
    const uploadCall = apiRequestMock.mock.calls.find(
      ([input]) => input === "/api/upload/token-1/documents"
    ) as [string, RequestInit] | undefined
    expect((uploadCall?.[1].body as FormData).get("checklist_item_id")).toBe(
      "item-1"
    )
    expect(refreshMock).toHaveBeenCalled()
  })
})
