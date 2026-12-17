// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { CandidateDetail } from "@/components/workspace/candidate-detail"
import { CrossExaminationPanel } from "@/components/workspace/cross-examination-panel"
import type { CandidateWithEvidence } from "@/lib/types"

const { apiRequestMock, TestApiClientError } = vi.hoisted(() => {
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

  return { apiRequestMock: vi.fn(), TestApiClientError }
})

vi.mock("@/lib/api-client", () => ({
  ApiClientError: TestApiClientError,
  apiRequest: apiRequestMock,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))

vi.mock("@/components/ui/toast", () => ({
  useToastManager: () => ({ add: vi.fn() }),
}))

vi.mock("@/components/workspace/attribute-comparison", () => ({
  AttributeComparison: () => <div data-testid="attribute-comparison" />,
}))

vi.mock("@/components/workspace/review-controls", () => ({
  ReviewControls: () => <div data-testid="review-controls" />,
}))

function response(overrides = {}) {
  return {
    crossExamination: {
      id: "cross-1",
      candidateId: "c1",
      status: "valid",
      advocateSummary:
        "The records share a matching full name and date of birth.",
      prosecutorSummary: "The records contain conflicting passport numbers.",
      advocateFactIds: ["fact-a"],
      prosecutorFactIds: ["fact-p"],
      reason: null,
      generatedAt: "2026-12-17T10:00:00.000Z",
      modelId: "accounts/fireworks/models/glm-5p3-flash",
      promptVersion: "cross_examination_v1",
      schemaVersion: "1",
      ...overrides,
    },
  }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("CrossExaminationPanel", () => {
  it("renders advocate and prosecutor columns", () => {
    render(<CrossExaminationPanel candidateId="c1" />)

    expect(screen.getByText("Advocate")).toBeInTheDocument()
    expect(screen.getByText("Prosecutor")).toBeInTheDocument()
    expect(
      screen.getByText("AI-generated adversarial review — not a decision.")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Cross-examine" })
    ).toBeInTheDocument()
  })

  it("calls the cross-examination API and renders both grounded arguments", async () => {
    apiRequestMock.mockResolvedValueOnce(response())
    render(<CrossExaminationPanel candidateId="c1" />)

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    await waitFor(() =>
      expect(
        screen.getByText(
          "The records share a matching full name and date of birth."
        )
      ).toBeInTheDocument()
    )
    expect(apiRequestMock).toHaveBeenCalledWith(
      "/api/candidates/c1/cross-examine",
      {
        method: "POST",
      }
    )
    expect(
      screen.getByText("The records contain conflicting passport numbers.")
    ).toBeInTheDocument()
    expect(screen.getByText("Cited fact fact-a")).toBeInTheDocument()
    expect(screen.getByText("Cited fact fact-p")).toBeInTheDocument()
    expect(screen.getByText("Validated citations")).toBeInTheDocument()
    expect(
      screen.getByText("The human reviewer remains the decision-maker.")
    ).toBeInTheDocument()
  })

  it("shows the rejection reason while preserving the deterministic-review boundary", async () => {
    apiRequestMock.mockResolvedValueOnce(
      response({
        status: "rejected",
        advocateSummary: "",
        prosecutorSummary: "",
        advocateFactIds: [],
        prosecutorFactIds: [],
        reason: "advocate_fact_out_of_group",
      })
    )
    render(<CrossExaminationPanel candidateId="c1" />)

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    await waitFor(() =>
      expect(screen.getByText("Argument rejected")).toBeInTheDocument()
    )
    expect(screen.getByText("advocate_fact_out_of_group")).toBeInTheDocument()
    expect(
      screen.getByText(
        "A citation violated the grounding rules. The deterministic comparison remains authoritative."
      )
    ).toBeInTheDocument()
    expect(screen.getByText("No AI argument displayed.")).toBeInTheDocument()
  })

  it("shows a useful failure state when the API fails", async () => {
    apiRequestMock.mockRejectedValueOnce(
      new TestApiClientError(
        "The model request timed out.",
        "MODEL_TIMEOUT",
        504
      )
    )
    render(<CrossExaminationPanel candidateId="c1" />)

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument())
    expect(
      screen.getByText("Could not cross-examine the candidate.")
    ).toBeInTheDocument()
    expect(screen.getByText("The model request timed out.")).toBeInTheDocument()
    expect(
      screen.getByText(
        "The deterministic comparison above remains authoritative."
      )
    ).toBeInTheDocument()
  })
})

describe("CandidateDetail integration", () => {
  it("renders the cross-examination panel for the selected candidate", () => {
    const mention = (
      key: string,
      filename: string
    ): CandidateWithEvidence["mentionA"] => ({
      id: `mention-${key}`,
      mentionKey: key,
      displayName: "Demo Person",
      roleInDocument: "applicant",
      documentId: `document-${key}`,
      documentFilename: filename,
      facts: [],
    })

    const candidate: CandidateWithEvidence = {
      id: "candidate-1",
      caseId: "case-1",
      rankingScore: 12,
      rankingBreakdown: {},
      reviewLabel: null,
      reviewStatus: "needs_review",
      conflictCount: 0,
      explanation: null,
      explanationFactIds: [],
      explanationStatus: "not_generated",
      mentionA: mention("a", "birth-record.pdf"),
      mentionB: mention("b", "passport.pdf"),
      evidence: [],
      reviewEvents: [],
    }

    render(<CandidateDetail candidate={candidate} />)

    expect(
      screen.getByLabelText("Adversarial cross-examination")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Cross-examine" })
    ).toBeInTheDocument()
  })
})
