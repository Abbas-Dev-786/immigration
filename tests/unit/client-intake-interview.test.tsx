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

import type { Playbook } from "@/lib/playbooks/catalog"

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

import { ClientIntakeInterview } from "@/components/intake/client-intake-interview"

const PLAYBOOK: Playbook = {
  key: "test-playbook",
  version: "1.0.0",
  countryCode: "CA",
  countryName: "Canada",
  routeName: "Study permit",
  applicantProfile: "Student",
  reasonCategory: "study",
  name: "Canada study permit — test playbook",
  description: "Starter playbook. Verify requirements.",
  verificationNote: "Starter only. Verify requirements.",
  templateKey: "canada-study-permit-starter",
  questions: [
    {
      key: "full_name",
      prompt: "What is your full legal name?",
      helpText: "As shown in your passport.",
      type: "short_text",
      required: true,
      maxLength: 120,
      options: [],
      canonicalKey: "full_name",
    },
    {
      key: "purpose_summary",
      prompt: "What is the purpose of this application?",
      helpText: "Describe your plan factually.",
      type: "long_text",
      required: true,
      maxLength: 1000,
      options: [],
      canonicalKey: null,
    },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  apiRequestMock.mockImplementation(async (input: string) => {
    if (input.endsWith("/answers")) {
      return {
        answer: {
          id: "answer-1",
          intake_session_id: "session-1",
          question_key: "full_name",
          answer_text: "Asha Verma",
          answered_at: "2026-12-20T10:00:00.000Z",
          created_at: "2026-12-20T10:00:00.000Z",
          updated_at: "2026-12-20T10:00:00.000Z",
        },
      }
    }
    if (input.endsWith("/complete")) {
      return {
        session: { id: "session-1", status: "completed" },
        answers: [],
        summary: {
          status: "valid",
          summary: {
            overview: "Asha plans to study in Canada.",
            keyFacts: [
              {
                label: "Applicant",
                value: "Asha Verma",
                questionKeys: ["full_name"],
              },
            ],
            followUpQuestions: [
              {
                question: "Which institution accepted you?",
                reason: "No institution was provided.",
                questionKeys: ["purpose_summary"],
              },
            ],
            citedQuestionKeys: ["full_name", "purpose_summary"],
          },
          citedQuestionKeys: ["full_name", "purpose_summary"],
          reason: null,
        },
      }
    }
    throw new Error(`Unexpected request ${input}`)
  })
})

afterEach(() => cleanup())

describe("ClientIntakeInterview", () => {
  it("guides a client through questions, saves answers, and shows the summary", async () => {
    render(
      <ClientIntakeInterview
        token="intake-token"
        caseTitle="Asha — study permit"
        clientName="Asha Verma"
        playbook={PLAYBOOK}
        initialAnswers={{}}
        initialCompleted={false}
        initialSummary={null}
        summaryStatus="not_generated"
      />
    )

    expect(
      screen.getByRole("heading", { name: "Before you begin" })
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Start interview" }))

    fireEvent.change(screen.getByLabelText("Your answer"), {
      target: { value: "  Asha Verma  " },
    })
    fireEvent.click(screen.getByRole("button", { name: "Continue" }))

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        "/api/intake/intake-token/answers",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question_key: "full_name",
            answer: "Asha Verma",
          }),
        }
      )
    })
    expect(
      await screen.findByText("What is the purpose of this application?")
    ).toBeVisible()

    fireEvent.change(screen.getByLabelText("Your answer"), {
      target: { value: "Study a master's degree in analytics." },
    })
    fireEvent.click(screen.getByRole("button", { name: "Submit interview" }))

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith(
        "/api/intake/intake-token/complete",
        { method: "POST" }
      )
    })
    expect(
      await screen.findByRole("heading", { name: "Interview submitted" })
    ).toBeVisible()
    expect(screen.getByText("Asha plans to study in Canada.")).toBeVisible()
    expect(screen.getByText("Which institution accepted you?")).toBeVisible()
  })

  it("resumes at the first unanswered question", () => {
    render(
      <ClientIntakeInterview
        token="intake-token"
        caseTitle="Asha — study permit"
        clientName="Asha Verma"
        playbook={PLAYBOOK}
        initialAnswers={{ full_name: "Asha Verma" }}
        initialCompleted={false}
        initialSummary={null}
        summaryStatus="not_generated"
      />
    )

    expect(
      screen.getByText("What is the purpose of this application?")
    ).toBeVisible()
    expect(screen.getByText("Question 2 of 2")).toBeVisible()
  })

  it("shows a validation message instead of sending an empty required answer", () => {
    render(
      <ClientIntakeInterview
        token="intake-token"
        caseTitle="Asha — study permit"
        clientName={null}
        playbook={PLAYBOOK}
        initialAnswers={{}}
        initialCompleted={false}
        initialSummary={null}
        summaryStatus="not_generated"
      />
    )
    fireEvent.click(screen.getByRole("button", { name: "Start interview" }))
    fireEvent.click(screen.getByRole("button", { name: "Continue" }))
    expect(screen.getByRole("alert")).toHaveTextContent(/required/i)
    expect(apiRequestMock).not.toHaveBeenCalled()
  })
})
