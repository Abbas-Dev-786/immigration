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

import type { IntakeFollowUpRoundRow } from "@/lib/types"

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

import { AdaptiveFollowUpPanel } from "@/components/intake/adaptive-follow-up-panel"

const ROUND: IntakeFollowUpRoundRow = {
  id: "round-old",
  case_id: "case-1",
  intake_session_id: "session-1",
  status: "valid",
  follow_ups: [
    {
      question: "Which bank accounts hold the available funds?",
      reason: "The answer gives a total without account details.",
      questionKeys: ["available_funds"],
    },
  ] as IntakeFollowUpRoundRow["follow_ups"],
  cited_question_keys: ["available_funds"],
  reason: null,
  model_id: "accounts/fireworks/models/glm-5p3-flash",
  prompt_version: "intake_follow_up_v1",
  schema_version: "intake_follow_up_schema_v1",
  duration_ms: 25,
  attempts: 1,
  usage: null,
  created_by: "user-1",
  created_at: "2026-12-20T09:00:00.000Z",
}

const NEW_ROUND: IntakeFollowUpRoundRow = {
  ...ROUND,
  id: "round-new",
  follow_ups: [
    {
      question: "Which institution and program did you choose?",
      reason: "The purpose answer does not name the institution.",
      questionKeys: ["purpose_summary"],
    },
  ] as IntakeFollowUpRoundRow["follow_ups"],
  cited_question_keys: ["purpose_summary"],
  created_at: "2026-12-20T10:00:00.000Z",
}

beforeEach(() => {
  vi.clearAllMocks()
  apiRequestMock.mockResolvedValue({ round: NEW_ROUND })
})

afterEach(() => cleanup())

describe("AdaptiveFollowUpPanel", () => {
  it("shows stored follow-ups, their cited answer keys, and the consultant-only notice", () => {
    render(
      <AdaptiveFollowUpPanel
        caseId="case-1"
        rounds={[ROUND]}
        hasAnswers
      />
    )

    expect(screen.getByText("Adaptive follow-up interview")).toBeVisible()
    expect(
      screen.getByText("Which bank accounts hold the available funds?")
    ).toBeVisible()
    expect(screen.getAllByText("available_funds").length).toBeGreaterThan(0)
    expect(screen.getByText(/never sent to the client automatically/i)).toBeVisible()
    expect(screen.getByText(/not legal advice/i)).toBeVisible()
  })

  it("generates a new follow-up round and displays it", async () => {
    render(
      <AdaptiveFollowUpPanel
        caseId="case-1"
        rounds={[ROUND]}
        hasAnswers
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Generate follow-ups" }))

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        "/api/cases/case-1/intake/follow-ups",
        { method: "POST" }
      )
    })
    expect(
      await screen.findByText("Which institution and program did you choose?")
    ).toBeVisible()
    expect(screen.getByText("Earlier follow-up rounds (1)")).toBeVisible()
    expect(refreshMock).toHaveBeenCalled()
  })

  it("disables generation until the client has saved an answer", () => {
    render(
      <AdaptiveFollowUpPanel
        caseId="case-1"
        rounds={[]}
        hasAnswers={false}
      />
    )
    expect(
      screen.getByRole("button", { name: "Generate follow-ups" })
    ).toBeDisabled()
    expect(screen.getByText(/Save at least one client answer/i)).toBeVisible()
  })
})
