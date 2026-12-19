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

const placeholderCopy = [
  "Run the cross-examination to generate this grounded argument.",
  "No AI argument for this role.",
] as const

function expectNeutralRoleShells() {
  expect(screen.getByRole("article", { name: "Advocate role" })).toBeVisible()
  expect(screen.getByRole("article", { name: "Prosecutor role" })).toBeVisible()
  expect(
    screen.queryByRole("article", { name: "Advocate argument" })
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole("article", { name: "Prosecutor argument" })
  ).not.toBeInTheDocument()
}

function expectNoEvidenceContent() {
  expect(screen.queryByText("Supporting evidence")).not.toBeInTheDocument()
  expect(screen.queryByText("Conflicting evidence")).not.toBeInTheDocument()
  for (const copy of placeholderCopy) {
    expect(screen.queryByText(copy)).not.toBeInTheDocument()
  }
}

function expectNoStaleArgument() {
  expect(
    screen.queryByText(
      "The records share a matching full name and date of birth."
    )
  ).not.toBeInTheDocument()
  expect(
    screen.queryByText("The records contain conflicting passport numbers.")
  ).not.toBeInTheDocument()
  expect(screen.queryByText("Validated citations")).not.toBeInTheDocument()
}

function expectAlertBeforeNeutralShells(alert: HTMLElement) {
  const advocateShell = screen.getByRole("article", { name: "Advocate role" })
  expect(alert.closest('[aria-live="polite"]')).toBeNull()
  expect(
    alert.compareDocumentPosition(advocateShell) &
      Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("CrossExaminationPanel", () => {
  it("renders neutral role shells before cross-examination", () => {
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

    expectNeutralRoleShells()
    expectNoEvidenceContent()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("labels the courtroom as AI-generated review support with a human boundary", () => {
    render(<CrossExaminationPanel candidateId="c1" factsById={new Map()} />)

    expect(
      screen.getByRole("region", {
        name: "Adversarial cross-examination",
      })
    ).toBeVisible()
    expect(
      screen.getByRole("heading", {
        level: 3,
        name: "Adversarial cross-examination",
      })
    ).toBeVisible()
    expect(
      screen.getByText("AI-generated adversarial review — not a decision.")
    ).toBeVisible()
    expect(
      screen.getByText("The human reviewer remains the decision-maker.")
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Cross-examine" })).toBeEnabled()
  })

  it("keeps the polite live region mounted while empty or pending and fills it on success", async () => {
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

    const liveRegion = screen.getByRole("status", {
      name: "Cross-examination result",
    })
    expect(liveRegion).toHaveAttribute("aria-live", "polite")
    expect(liveRegion).toBeEmptyDOMElement()

    let resolveResponse:
      ((value: ReturnType<typeof response>) => void) | undefined
    apiRequestMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveResponse = resolve
        })
    )
    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    expect(
      screen.getByRole("button", { name: "Cross-examining…" })
    ).toBeDisabled()
    expect(
      screen.getByRole("status", { name: "Cross-examination result" })
    ).toBe(liveRegion)
    expect(liveRegion).toBeEmptyDOMElement()

    expect(resolveResponse).toBeDefined()
    await act(async () => {
      resolveResponse?.(response())
    })

    await waitFor(() =>
      expect(screen.getByText("Validated citations")).toBeVisible()
    )
    expect(liveRegion).toContainElement(screen.getByText("Validated citations"))
    expect(liveRegion).toContainElement(
      screen.getByRole("article", { name: "Advocate argument" })
    )
  })

  it("renders evidence cards and structured citations only after a valid result", async () => {
    apiRequestMock.mockResolvedValueOnce(response())
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    const validated = await waitFor(() =>
      screen.getByText("Validated citations")
    )
    expect(validated).toBeVisible()
    expect(validated.closest('[aria-live="polite"]')).not.toBeNull()
    expect(
      screen.queryByRole("article", { name: "Advocate role" })
    ).not.toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()

    const advocateCard = screen.getByRole("article", {
      name: "Advocate argument",
    })
    expect(within(advocateCard).getByText("Supporting evidence")).toBeVisible()
    const citations = within(advocateCard).getByRole("list", {
      name: "Advocate cited deterministic facts",
    })
    expect(citations).toBeVisible()
    const citation = within(citations).getByRole("listitem")
    expect(citation).toHaveTextContent("name: Demo Person")
    expect(citation).toHaveTextContent("“Full name: Demo Person” · p. 1")

    const prosecutorCard = screen.getByRole("article", {
      name: "Prosecutor argument",
    })
    expect(
      within(prosecutorCard).getByText("Conflicting evidence")
    ).toBeVisible()
    expect(
      within(prosecutorCard).getByRole("list", {
        name: "Prosecutor cited deterministic facts",
      })
    ).toBeVisible()
  })

  it("calls the cross-examination API and renders both grounded arguments", async () => {
    const onResult = vi.fn()
    const apiResponse = response()
    apiRequestMock.mockResolvedValueOnce(apiResponse)
    render(
      <CrossExaminationPanel
        candidateId="c1"
        factsById={factsById}
        onResult={onResult}
      />
    )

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
    expect(onResult).toHaveBeenCalledWith(apiResponse.crossExamination)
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
    expectNeutralRoleShells()
    expectNoEvidenceContent()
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

  it("shows the rejection reason before neutral shells without evidence content", async () => {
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

    const alert = await waitFor(() => screen.getByRole("alert"))
    expect(within(alert).getByText("Argument rejected")).toBeVisible()
    expect(within(alert).getByText("advocate_fact_out_of_group")).toBeVisible()
    expect(within(alert).getByText("No AI argument displayed.")).toBeVisible()
    expect(
      within(alert).getByText(
        "The AI argument failed grounding validation. The deterministic comparison remains authoritative."
      )
    ).toBeVisible()
    expectAlertBeforeNeutralShells(alert)
    expectNeutralRoleShells()
    expectNoEvidenceContent()
    expectNoStaleArgument()
  })

  it("shows the not-generated reason before neutral shells without evidence content", async () => {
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

    const alert = await waitFor(() =>
      screen.getByText("No cross-examination generated")
    )
    expect(alert).toBeVisible()
    const alertRegion = screen.getByRole("alert")
    expect(
      within(alertRegion).getByText("advocate_model_error:MODEL_TIMEOUT")
    ).toBeVisible()
    expect(
      within(alertRegion).getByText("No AI argument displayed.")
    ).toBeVisible()
    expect(
      within(alertRegion).getByText(
        "The deterministic comparison remains authoritative."
      )
    ).toBeVisible()
    expectAlertBeforeNeutralShells(alertRegion)
    expectNeutralRoleShells()
    expectNoEvidenceContent()
    expectNoStaleArgument()
  })

  it("shows a useful failure state before neutral shells when the API fails", async () => {
    apiRequestMock.mockRejectedValueOnce(
      new TestApiClientError(
        "The model request timed out.",
        "MODEL_TIMEOUT",
        504
      )
    )
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    const alert = await waitFor(() => screen.getByRole("alert"))
    expect(
      within(alert).getByText("Could not cross-examine the candidate.")
    ).toBeVisible()
    expect(
      within(alert).getByText("The model request timed out.")
    ).toBeVisible()
    expect(
      within(alert).getByText(
        "The deterministic comparison above remains authoritative."
      )
    ).toBeVisible()
    expectAlertBeforeNeutralShells(alert)
    expectNeutralRoleShells()
    expectNoEvidenceContent()
    expectNoStaleArgument()
  })

  it("hides previous evidence while another cross-examination is pending", async () => {
    apiRequestMock.mockResolvedValueOnce(response())
    apiRequestMock.mockImplementationOnce(() => new Promise(() => {}))
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))
    await waitFor(() =>
      expect(screen.getByText("Validated citations")).toBeVisible()
    )

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    expect(
      screen.getByRole("button", { name: "Cross-examining…" })
    ).toBeDisabled()
    expectNeutralRoleShells()
    expectNoEvidenceContent()
    expectNoStaleArgument()
  })

  it("replaces previous evidence with neutral shells after a later API failure", async () => {
    apiRequestMock.mockResolvedValueOnce(response())
    apiRequestMock.mockRejectedValueOnce(
      new TestApiClientError(
        "The model request timed out.",
        "MODEL_TIMEOUT",
        504
      )
    )
    render(<CrossExaminationPanel candidateId="c1" factsById={factsById} />)

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))
    await waitFor(() =>
      expect(screen.getByText("Validated citations")).toBeVisible()
    )

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine" }))

    const alert = await waitFor(() => screen.getByRole("alert"))
    expect(
      within(alert).getByText("Could not cross-examine the candidate.")
    ).toBeVisible()
    expectAlertBeforeNeutralShells(alert)
    expectNeutralRoleShells()
    expectNoEvidenceContent()
    expectNoStaleArgument()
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
