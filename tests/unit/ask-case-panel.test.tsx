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

import type { CaseQuestionRow } from "@/lib/types"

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

import { AskCasePanel } from "@/components/ask/ask-case-panel"

const EXISTING: CaseQuestionRow = {
  id: "question-old",
  case_id: "case-1",
  question: "Which checklist items are missing?",
  status: "insufficient_evidence",
  answer: "No checklist has been created for this case yet.",
  citations: [],
  reason: null,
  model_id: "accounts/fireworks/models/glm-5p3-flash",
  prompt_version: "case_qa_v1",
  schema_version: "case_answer_schema_v1",
  duration_ms: 0,
  attempts: 0,
  usage: null,
  created_by: "user-1",
  created_at: "2026-12-20T09:00:00.000Z",
}

const NEW_RECORD: CaseQuestionRow = {
  ...EXISTING,
  id: "question-new",
  question: "What name did the client provide?",
  status: "answered",
  answer: "The client stated Asha Verma.",
  citations: [
    {
      id: "intake:full_name",
      kind: "intake_answer",
      label: "Client intake — Full legal name",
      excerpt: "Asha Verma",
    },
  ],
  created_at: "2026-12-20T10:00:00.000Z",
}

beforeEach(() => {
  vi.clearAllMocks()
  apiRequestMock.mockResolvedValue({ question: NEW_RECORD })
})

afterEach(() => cleanup())

describe("AskCasePanel", () => {
  it("renders grounded status, suggested prompts, and history", () => {
    render(<AskCasePanel caseId="case-1" initialQuestions={[EXISTING]} />)

    expect(screen.getByText("Ask the case")).toBeVisible()
    expect(screen.getByText("Insufficient evidence")).toBeVisible()
    expect(
      screen.getByText("No checklist has been created for this case yet.")
    ).toBeVisible()
    expect(
      screen.getByRole("button", {
        name: "Which required checklist items are still missing?",
      })
    ).toBeVisible()
    expect(screen.getByText(/not legal advice/i)).toBeVisible()
  })

  it("collapses long citation lists after the first four sources", () => {
    const manyCitations = Array.from({ length: 6 }, (_, index) => ({
      id: `checklist:item-${String(index + 1)}`,
      kind: "checklist_item" as const,
      label: `Checklist — Source ${String(index + 1)}`,
      excerpt: `Excerpt ${String(index + 1)}`,
    }))
    render(
      <AskCasePanel
        caseId="case-1"
        initialQuestions={[
          {
            ...NEW_RECORD,
            citations: manyCitations as CaseQuestionRow["citations"],
          },
        ]}
      />
    )

    expect(screen.getByText("Checklist — Source 1")).toBeVisible()
    expect(screen.getByText("Checklist — Source 4")).toBeVisible()
    expect(screen.getByText("Show 2 more sources")).toBeVisible()
  })

  it("submits a question and displays the cited answer", async () => {
    render(<AskCasePanel caseId="case-1" initialQuestions={[EXISTING]} />)

    fireEvent.click(
      screen.getByRole("button", {
        name: "Where do the client's answers conflict with the documents?",
      })
    )
    expect(screen.getByLabelText("Question about this case")).toHaveValue(
      "Where do the client's answers conflict with the documents?"
    )
    fireEvent.change(screen.getByLabelText("Question about this case"), {
      target: { value: "What name did the client provide?" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Ask case" }))

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith("/api/cases/case-1/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "What name did the client provide?" }),
      })
    })
    expect(await screen.findByText("The client stated Asha Verma.")).toBeVisible()
    expect(screen.getByText("Grounded answer")).toBeVisible()
    expect(
      screen.getAllByText("Client intake — Full legal name").length
    ).toBeGreaterThan(0)
    expect(screen.getByText("Earlier questions (1)")).toBeVisible()
    expect(refreshMock).toHaveBeenCalled()
  })
})
