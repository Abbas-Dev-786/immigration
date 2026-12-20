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

import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"
import type {
  IntakeAnswerRow,
  IntakeSessionRow,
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

import { IntakePanel } from "@/components/intake/intake-panel"

const PLAYBOOK = getPlaybook(DEFAULT_PLAYBOOK_KEY)!

const SESSION: IntakeSessionRow = {
  id: "session-1",
  case_id: "case-1",
  playbook_key: PLAYBOOK.key,
  playbook_version: PLAYBOOK.version,
  token_hash: "a".repeat(64),
  status: "completed",
  expires_at: "2026-12-27T09:00:00.000Z",
  revoked_at: null,
  completed_at: "2026-12-20T10:00:00.000Z",
  summary: {
    overview: "Asha is applying to study data analytics.",
    keyFacts: [
      { label: "Applicant", value: "Asha Verma", questionKeys: ["full_name"] },
    ],
    followUpQuestions: [
      {
        question: "Which bank accounts hold the funds?",
        reason: "Account details were not supplied.",
        questionKeys: ["available_funds"],
      },
    ],
    citedQuestionKeys: ["full_name", "available_funds"],
  },
  summary_status: "valid",
  summary_cited_keys: ["full_name", "available_funds"],
  summary_reason: null,
  created_by: "user-1",
  last_used_at: "2026-12-20T09:55:00.000Z",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T10:00:00.000Z",
}

const ANSWERS: IntakeAnswerRow[] = [
  {
    id: "answer-1",
    intake_session_id: "session-1",
    question_key: "full_name",
    answer_text: "Asha Verma",
    answered_at: "2026-12-20T09:50:00.000Z",
    created_at: "2026-12-20T09:50:00.000Z",
    updated_at: "2026-12-20T09:50:00.000Z",
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  apiRequestMock.mockResolvedValue({
    path: "/intake/secure-intake-token",
    expiresAt: "2026-12-27T10:00:00.000Z",
    playbookName: PLAYBOOK.name,
  })
})

afterEach(() => cleanup())

describe("IntakePanel", () => {
  it("shows playbook context, completed answers, AI summary, and follow-ups", () => {
    render(
      <IntakePanel
        caseId="case-1"
        playbook={PLAYBOOK}
        session={SESSION}
        answers={ANSWERS}
      />
    )

    expect(screen.getByText("Client intake")).toBeVisible()
    expect(screen.getByText(PLAYBOOK.name)).toBeVisible()
    expect(screen.getByText("Completed")).toBeVisible()
    expect(screen.getAllByText("Asha Verma").length).toBeGreaterThan(0)
    expect(
      screen.getByText("Asha is applying to study data analytics.")
    ).toBeVisible()
    expect(
      screen.getByText("Which bank accounts hold the funds?")
    ).toBeVisible()
    expect(screen.getByText(/not legal advice/i)).toBeVisible()
  })

  it("uses replacement wording and collapses raw answers when a brief is ready", () => {
    render(
      <IntakePanel
        caseId="case-1"
        playbook={PLAYBOOK}
        session={SESSION}
        answers={ANSWERS}
      />
    )

    expect(
      screen.getByRole("button", { name: "Replace intake link" })
    ).toBeVisible()
    expect(
      screen.queryByRole("button", { name: "Create client intake link" })
    ).toBeNull()
    expect(screen.getByText("View all 1 client answers")).toBeVisible()
    expect(
      screen.getByText(/full link is shown only when it is created/i)
    ).toBeVisible()
  })

  it("explains when a completed interview has no usable AI brief", () => {
    render(
      <IntakePanel
        caseId="case-1"
        playbook={PLAYBOOK}
        session={{
          ...SESSION,
          summary: null,
          summary_status: "not_generated",
        }}
        answers={ANSWERS}
      />
    )

    expect(screen.getByText("Brief unavailable")).toBeVisible()
    expect(screen.getByText(/AI brief was not generated/i)).toBeVisible()
    expect(screen.getByText("Asha Verma")).toBeVisible()
  })

  it("creates a secure intake link and shows the copyable URL", async () => {
    render(
      <IntakePanel
        caseId="case-1"
        playbook={PLAYBOOK}
        session={null}
        answers={[]}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Create client intake link" })
    )

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        "/api/cases/case-1/intake-link",
        {
          method: "POST",
        }
      )
    })
    expect(await screen.findByLabelText("Client intake link")).toHaveValue(
      "http://localhost:3000/intake/secure-intake-token"
    )
  })
})
