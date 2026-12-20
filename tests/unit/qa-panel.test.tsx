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

import type { QaFindingRow } from "@/lib/supabase/database.types"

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

import { QaPanel } from "@/components/qa/qa-panel"

const FINDING: QaFindingRow = {
  id: "finding-1",
  case_id: "case-1",
  checklist_item_id: "item-1",
  document_id: "doc-1",
  rule_id: "document_expired",
  rule_version: "qa_rules_v1",
  severity: "critical",
  status: "open",
  fingerprint: "document_expired:fact-1",
  title: "Document expiry date is in the past: passport.pdf",
  description: "The extracted expiry date is before the review date.",
  evidence: { rawValue: "2020-01-01", sourcePages: [1] },
  consultant_note: null,
  resolved_by: null,
  resolved_at: null,
  created_at: "2026-12-20T10:00:00.000Z",
  updated_at: "2026-12-20T10:00:00.000Z",
}

beforeEach(() => {
  vi.clearAllMocks()
  apiRequestMock.mockImplementation(async (input: string) => {
    if (input.endsWith("/qa")) {
      return {
        findings: 1,
        open: 1,
        resolved: 0,
        dismissed: 0,
        critical: 1,
        warning: 0,
        info: 0,
      }
    }
    return { finding: { ...FINDING, status: "resolved" } }
  })
})

afterEach(() => cleanup())

describe("QaPanel", () => {
  it("renders findings with severity, source document, evidence, and report link", () => {
    render(
      <QaPanel
        caseId="case-1"
        findings={[FINDING]}
        documents={[{ id: "doc-1", filename: "passport.pdf" }]}
        checklistItems={[{ id: "item-1", title: "Passport bio page" }]}
      />
    )

    expect(screen.getByText("Packet QA")).toBeVisible()
    expect(screen.getByText(FINDING.title)).toBeVisible()
    expect(screen.getByText("Critical")).toBeVisible()
    expect(screen.getByText("Open")).toBeVisible()

    expect(screen.getByText(/2020-01-01/)).toBeVisible()
    expect(
      screen.getByRole("link", { name: /Download QA report/i })
    ).toHaveAttribute("href", "/api/cases/case-1/qa-report?format=md")
  })

  it("runs deterministic QA checks and refreshes the case", async () => {
    render(
      <QaPanel
        caseId="case-1"
        findings={[]}
        documents={[{ id: "doc-1", filename: "passport.pdf" }]}
        checklistItems={[]}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Run QA checks" }))

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith("/api/cases/case-1/qa", {
        method: "POST",
      })
    })
    expect(refreshMock).toHaveBeenCalled()
  })

  it("resolves a finding through the consultant action endpoint", async () => {
    render(
      <QaPanel
        caseId="case-1"
        findings={[FINDING]}
        documents={[{ id: "doc-1", filename: "passport.pdf" }]}
        checklistItems={[]}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: `Resolve ${FINDING.title}` })
    )

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        "/api/cases/case-1/qa/finding-1",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "resolve" }),
        }
      )
    })
    expect(refreshMock).toHaveBeenCalled()
  })
})
