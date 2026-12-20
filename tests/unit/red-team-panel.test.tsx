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
  QaFindingRow,
  RedTeamReviewRow,
} from "@/lib/types"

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

import { RedTeamPanel } from "@/components/reviews/red-team-panel"

const ITEM: ChecklistItemRow = {
  id: "item-1",
  case_id: "case-1",
  title: "Passport bio page",
  description: "Passport identity page",
  category: "identity",
  required: true,
  status: "approved",
  sort_order: 0,
  single_package: false,
  consultant_note: null,
  approved_at: "2026-12-20T09:10:00.000Z",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:10:00.000Z",
}

const FINDING: QaFindingRow = {
  id: "qa-1",
  case_id: "case-1",
  checklist_item_id: null,
  document_id: null,
  rule_id: "rule",
  rule_version: "qa_rules_v1",
  severity: "warning",
  status: "open",
  fingerprint: "qa-1",
  title: "Expiry issue",
  description: "Expiry needs review.",
  evidence: {},
  consultant_note: null,
  resolved_by: null,
  resolved_at: null,
  created_at: "2026-12-20T09:20:00.000Z",
  updated_at: "2026-12-20T09:20:00.000Z",
}

const REVIEW: RedTeamReviewRow = {
  id: "review-old",
  case_id: "case-1",
  status: "valid",
  advocate_summary: "The checklist records one approved passport item.",
  challenger_summary: "One QA finding about expiry remains open.",
  advocate_citation_ids: ["checklist:item-1"],
  challenger_citation_ids: ["qa:qa-1"],
  reason: null,
  model_id: "accounts/fireworks/models/glm-5p3-flash",
  prompt_version: "red_team_v1",
  schema_version: "red_team_argument_schema_v1",
  duration_ms: 30,
  attempts: 2,
  usage: null,
  created_by: "user-1",
  generated_at: "2026-12-20T09:30:00.000Z",
}

const NEW_REVIEW: RedTeamReviewRow = {
  ...REVIEW,
  id: "review-new",
  advocate_summary: "Two approved checklist items are recorded.",
  challenger_summary: "One open QA finding remains for review.",
  generated_at: "2026-12-20T10:00:00.000Z",
}

beforeEach(() => {
  vi.clearAllMocks()
  apiRequestMock.mockResolvedValue({ review: NEW_REVIEW })
})

afterEach(() => cleanup())

describe("RedTeamPanel", () => {
  it("shows both grounded roles, resolved citation labels, and non-legal notice", () => {
    render(
      <RedTeamPanel
        caseId="case-1"
        reviews={[REVIEW]}
        checklistItems={[ITEM]}
        qaFindings={[FINDING]}
      />
    )

    expect(screen.getByText("Pre-submission Red Team")).toBeVisible()
    expect(screen.getByText("Advocate")).toBeVisible()
    expect(screen.getByText("Challenger")).toBeVisible()
    expect(screen.getByText(REVIEW.advocate_summary)).toBeVisible()
    expect(screen.getByText(REVIEW.challenger_summary)).toBeVisible()
    expect(
      screen.getByText("Checklist — Passport bio page")
    ).toBeVisible()
    expect(screen.getByText("QA — Expiry issue")).toBeVisible()
    expect(screen.getByText(/not legal advice/i)).toBeVisible()
  })

  it("runs a new review and displays the returned snapshot", async () => {
    render(
      <RedTeamPanel
        caseId="case-1"
        reviews={[REVIEW]}
        checklistItems={[ITEM]}
        qaFindings={[FINDING]}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Run Red Team review" })
    )

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        "/api/cases/case-1/red-team",
        { method: "POST" }
      )
    })
    expect(
      await screen.findByText("Two approved checklist items are recorded.")
    ).toBeVisible()
    expect(
      screen.getByText("Earlier Red Team snapshots (1)")
    ).toBeVisible()
    expect(refreshMock).toHaveBeenCalled()
  })
})
