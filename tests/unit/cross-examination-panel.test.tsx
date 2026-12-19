// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { CandidateDetail } from "@/components/workspace/candidate-detail"
import { CrossExaminationPanel } from "@/components/workspace/cross-examination-panel"
import type { AttributeFactRow, CandidateWithEvidence } from "@/lib/types"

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

function fact(
  id: string,
  attributeType: AttributeFactRow["attribute_type"],
  rawValue: string,
  sourceQuote: string,
  sourcePage: number
): AttributeFactRow {
  return {
    id,
    person_mention_id: "mention-a",
    attribute_type: attributeType,
    raw_value: rawValue,
    normalized_value: rawValue,
    normalization_method: "identity",
    calendar_system: null,
    identifier_type: null,
    relationship_role: null,
    relationship_person: null,
    source_page: sourcePage,
    source_quote: sourceQuote,
    source_locator_status: "verified",
    ambiguity_status: "none",
    extraction_model_id: "test-extraction-model",
    created_at: "2026-12-17T09:00:00.000Z",
  }
}

const advocateFact = fact(
  "fact-a",
  "name",
  "Demo Person",
  "Full name: Demo Person",
  1
)
const prosecutorFact = fact(
  "fact-p",
  "document_id",
  "PASSPORT-123",
  "Passport number: PASSPORT-123",
  3
)
const factsById = new Map<string, AttributeFactRow>([
  [advocateFact.id, advocateFact],
  [prosecutorFact.id, prosecutorFact],
])

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("CrossExaminationPanel", () => {
  it("renders advocate and prosecutor arguments", () => {
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

    expect(screen.getByText("Advocate")).toBeInTheDocument()
    expect(screen.getByText("Prosecutor")).toBeInTheDocument()
    expect(
      screen.getByText("AI-generated adversarial review — not a decision.")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Cross-examine" })
    ).toBeInTheDocument()
  })

  it("presents a prominent courtroom spotlight with explicit AI and human boundaries", () => {
    render(<CrossExaminationPanel candidateId="c1" factsById={new Map()} />)

    const spotlight = screen.getByRole("region", {
      name: "Adversarial cross-examination",
    })
    expect(spotlight).toHaveClass("bg-card", "shadow-md", "ring-1")
    expect(
      screen.getByRole("heading", {
        level: 3,
        name: "Adversarial cross-examination",
      })
    ).toHaveClass("text-base", "font-semibold")
    expect(
      screen.getByText("AI-generated adversarial review — not a decision.")
    ).toBeVisible()
    expect(
      screen.getByText("AI-generated adversarial review — not a decision.")
    ).toHaveClass("font-semibold")
    expect(
      screen.getByText("The human reviewer remains the decision-maker.")
    ).toBeVisible()
    expect(
      screen.getByText("The human reviewer remains the decision-maker.")
    ).toHaveClass("font-medium")
    expect(screen.getByRole("button", { name: "Cross-examine" })).toHaveClass(
      "w-full"
    )
  })

  it("presents role arguments as stacked evidence cards with structured citation lists", async () => {
    apiRequestMock.mockResolvedValueOnce(response())
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    await waitFor(() =>
      expect(screen.getByText("Validated citations")).toBeInTheDocument()
    )

    const argumentGrid = screen.getByRole("group", {
      name: "Advocate and Prosecutor arguments",
    })
    expect(argumentGrid).toHaveClass("grid-cols-1")

    const advocateCard = screen.getByRole("article", {
      name: "Advocate argument",
    })
    expect(advocateCard).toHaveClass("bg-card", "shadow-sm", "ring-1")

    const citations = within(advocateCard).getByRole("list", {
      name: "Advocate cited deterministic facts",
    })
    expect(citations).toHaveClass("flex-col")
    const citation = within(citations).getByRole("listitem")
    expect(citation).toHaveTextContent("name: Demo Person")
    expect(citation).toHaveTextContent("“Full name: Demo Person” · p. 1")
  })

  it("calls the cross-examination API and renders both grounded arguments", async () => {
    apiRequestMock.mockResolvedValueOnce(response())
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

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
    expect(screen.getByText("name: Demo Person")).toBeInTheDocument()
    expect(screen.getByText("document_id: PASSPORT-123")).toBeInTheDocument()
    expect(
      screen.getByText("“Full name: Demo Person” · p. 1")
    ).toBeInTheDocument()
    expect(
      screen.getByText("“Passport number: PASSPORT-123” · p. 3")
    ).toBeInTheDocument()
    expect(screen.getByText("Validated citations")).toBeInTheDocument()
    expect(
      screen.getByText("The human reviewer remains the decision-maker.")
    ).toBeInTheDocument()
  })

  it("clears the previous result when the selected candidate changes", async () => {
    apiRequestMock.mockResolvedValueOnce(response())
    const view = render(
      <CrossExaminationPanel candidateId="c1" factsById={factsById} />
    )

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    await waitFor(() =>
      expect(
        screen.getByText(
          "The records share a matching full name and date of birth."
        )
      ).toBeInTheDocument()
    )

    view.rerender(
      <CrossExaminationPanel candidateId="c2" factsById={factsById} />
    )

    expect(
      screen.queryByText(
        "The records share a matching full name and date of birth."
      )
    ).not.toBeInTheDocument()
    expect(screen.queryByText("Validated citations")).not.toBeInTheDocument()
    expect(screen.queryByText("name: Demo Person")).not.toBeInTheDocument()
  })

  it("ignores a stale response after the selected candidate changes", async () => {
    let resolveStaleResponse:
      ((value: ReturnType<typeof response>) => void) | undefined
    apiRequestMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStaleResponse = resolve
        })
    )
    const view = render(
      <CrossExaminationPanel candidateId="c1" factsById={factsById} />
    )

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))
    view.rerender(
      <CrossExaminationPanel candidateId="c2" factsById={factsById} />
    )

    expect(resolveStaleResponse).toBeDefined()
    await act(async () => {
      resolveStaleResponse?.(response())
    })

    expect(
      screen.queryByText(
        "The records share a matching full name and date of birth."
      )
    ).not.toBeInTheDocument()
    expect(screen.queryByText("Validated citations")).not.toBeInTheDocument()
    expect(apiRequestMock).toHaveBeenCalledTimes(1)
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
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    await waitFor(() =>
      expect(screen.getByText("Argument rejected")).toBeInTheDocument()
    )
    expect(screen.getByText("advocate_fact_out_of_group")).toHaveClass(
      "break-all"
    )
    expect(
      screen.getByText(
        "The AI argument failed grounding validation. The deterministic comparison remains authoritative."
      )
    ).toBeInTheDocument()
    expect(screen.getByText("No AI argument displayed.")).toBeInTheDocument()
  })

  it("shows the not-generated reason without displaying an AI argument", async () => {
    apiRequestMock.mockResolvedValueOnce(
      response({
        status: "not_generated",
        advocateSummary: "",
        prosecutorSummary: "",
        advocateFactIds: [],
        prosecutorFactIds: [],
        reason: "advocate_model_error:MODEL_TIMEOUT",
      })
    )
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    await waitFor(() =>
      expect(
        screen.getByText("No cross-examination generated")
      ).toBeInTheDocument()
    )
    expect(
      screen.getByText("advocate_model_error:MODEL_TIMEOUT")
    ).toBeInTheDocument()
    expect(screen.getByText("No AI argument displayed.")).toBeInTheDocument()
    expect(
      screen.getByText("The deterministic comparison remains authoritative.")
    ).toBeInTheDocument()
    expect(
      screen.queryByText(
        "The records share a matching full name and date of birth."
      )
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText("The records contain conflicting passport numbers.")
    ).not.toBeInTheDocument()
  })

  it("shows a useful failure state when the API fails", async () => {
    apiRequestMock.mockRejectedValueOnce(
      new TestApiClientError(
        "The model request timed out.",
        "MODEL_TIMEOUT",
        504
      )
    )
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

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
  it("passes deterministic fact details into the cross-examination panel", async () => {
    const factA = { ...advocateFact, person_mention_id: "mention-a" }
    const factP = { ...prosecutorFact, person_mention_id: "mention-b" }
    const mention = (
      key: string,
      filename: string,
      facts: AttributeFactRow[]
    ): CandidateWithEvidence["mentionA"] => ({
      id: `mention-${key}`,
      mentionKey: key,
      displayName: "Demo Person",
      roleInDocument: "applicant",
      documentId: `document-${key}`,
      documentFilename: filename,
      facts,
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
      mentionA: mention("a", "birth-record.pdf", [factA]),
      mentionB: mention("b", "passport.pdf", [factP]),
      evidence: [],
      reviewEvents: [],
    }

    apiRequestMock.mockResolvedValueOnce(response())
    render(<CandidateDetail candidate={candidate} />)

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    await waitFor(() =>
      expect(screen.getByText("Validated citations")).toBeInTheDocument()
    )
    expect(screen.getByText("name: Demo Person")).toBeInTheDocument()
    expect(screen.getByText("document_id: PASSPORT-123")).toBeInTheDocument()
    expect(
      screen.getByText("“Full name: Demo Person” · p. 1")
    ).toBeInTheDocument()
    expect(
      screen.getByText("“Passport number: PASSPORT-123” · p. 3")
    ).toBeInTheDocument()
  })
})
