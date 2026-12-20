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
  ChecklistItemRow,
  ClientRow,
  DocumentRow,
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

import { ChecklistPanel } from "@/components/checklists/checklist-panel"

const CLIENT: ClientRow = {
  id: "client-1",
  owner_id: "user-1",
  full_name: "Asha Verma",
  email: "asha@example.test",
  phone: "+91 99999 00000",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
}

function item(overrides: Partial<ChecklistItemRow>): ChecklistItemRow {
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

const ITEMS: ChecklistItemRow[] = [
  item({
    id: "item-1",
    title: "Passport bio page",
    status: "missing",
    sort_order: 0,
    single_package: false,
  }),
  item({
    id: "item-2",
    title: "Bank statements",
    description: "Recent statements.",
    category: "finance",
    status: "received",
    sort_order: 1,
    single_package: false,
  }),
  item({
    id: "item-3",
    title: "Photograph",
    description: "Recent digital photograph.",
    status: "approved",
    sort_order: 2,
  }),
]

const DOCUMENTS: DocumentRow[] = [
  {
    id: "doc-1",
    case_id: "case-1",
    filename: "bank-statement.pdf",
    mime_type: "application/pdf",
    storage_path: "user-1/case-1/doc-1.pdf",
    file_sha256: "a".repeat(64),
    page_count: 2,
    status: "queued",
    error_code: null,
    error_message: null,
    extraction_run_id: null,
    checklist_item_id: "item-2",
    upload_source: "client",
    created_at: "2026-12-20T09:30:00.000Z",
    updated_at: "2026-12-20T09:30:00.000Z",
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  apiRequestMock.mockImplementation(
    async (input: string, init?: RequestInit) => {
      if (input.endsWith("/portal-link")) {
        return {
          path: "/upload/secure-token",
          expiresAt: "2027-01-03T10:00:00.000Z",
        }
      }
      if (input.endsWith("/checklist")) {
        return { item: item({ id: "item-4", title: "New item" }) }
      }
      if (input.includes("/checklist/")) {
        return { item: { ...ITEMS[1], status: "approved" } }
      }
      if (input.endsWith("/reminders")) {
        return {
          reminder: {
            id: "reminder-1",
            case_id: "case-1",
            channel: "whatsapp",
            recipient: CLIENT.phone,
            checklist_item_ids: ["item-1"],
            subject: "Documents still needed",
            body: "Please upload Passport bio page.",
            created_by: "user-1",
            created_at: "2026-12-20T10:00:00.000Z",
          },
          actionUrl: "https://wa.me/919999900000?text=Please%20upload",
        }
      }
      throw new Error(`Unexpected request: ${input} ${init?.method ?? "GET"}`)
    }
  )
})

afterEach(() => {
  cleanup()
})

describe("ChecklistPanel", () => {
  it("shows client context, approved progress, and received files", () => {
    render(
      <ChecklistPanel
        caseId="case-1"
        client={CLIENT}
        items={ITEMS}
        documents={DOCUMENTS}
      />
    )

    expect(screen.getByText("Asha Verma")).toBeVisible()
    expect(screen.getByText("1 of 3 approved")).toBeVisible()
    expect(screen.getByText("bank-statement.pdf")).toBeVisible()
    expect(screen.getByText("Missing")).toBeVisible()
    expect(screen.getByText("Received")).toBeVisible()
    expect(screen.getByText("Approved")).toBeVisible()
    expect(
      screen.getByText(
        /verify every item against the current official requirements/i
      )
    ).toBeVisible()
  })

  it("creates a one-time client upload link and shows the full URL", async () => {
    render(
      <ChecklistPanel
        caseId="case-1"
        client={CLIENT}
        items={ITEMS}
        documents={DOCUMENTS}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Create client upload link" })
    )

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        "/api/cases/case-1/portal-link",
        {
          method: "POST",
        }
      )
    })
    const linkInput = await screen.findByLabelText("Client upload link")
    expect(linkInput).toHaveValue("http://localhost:3000/upload/secure-token")
    expect(screen.getByText(/expires/i)).toBeVisible()
  })

  it("approves a received item through the checklist endpoint", async () => {
    render(
      <ChecklistPanel
        caseId="case-1"
        client={CLIENT}
        items={ITEMS}
        documents={DOCUMENTS}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Approve Bank statements" })
    )

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        "/api/cases/case-1/checklist/item-2",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "approve" }),
        }
      )
    })
    expect(refreshMock).toHaveBeenCalled()
  })

  it("prepares a WhatsApp reminder for missing items", async () => {
    render(
      <ChecklistPanel
        caseId="case-1"
        client={CLIENT}
        items={ITEMS}
        documents={DOCUMENTS}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "WhatsApp reminder" }))

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        "/api/cases/case-1/reminders",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel: "whatsapp" }),
        }
      )
    })
    expect(
      await screen.findByRole("link", { name: "Open WhatsApp" })
    ).toHaveAttribute("href", "https://wa.me/919999900000?text=Please%20upload")
  })

  it("adds a custom checklist item", async () => {
    render(
      <ChecklistPanel
        caseId="case-1"
        client={CLIENT}
        items={ITEMS}
        documents={DOCUMENTS}
      />
    )

    fireEvent.change(screen.getByLabelText("New checklist item title"), {
      target: { value: "Police clearance certificate" },
    })
    fireEvent.change(
      screen.getByLabelText("New checklist item description (optional)"),
      {
        target: { value: "Current clearance certificate." },
      }
    )
    fireEvent.click(screen.getByRole("button", { name: "Add item" }))

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        "/api/cases/case-1/checklist",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Police clearance certificate",
            description: "Current clearance certificate.",
            required: true,
          }),
        }
      )
    })
  })
})
