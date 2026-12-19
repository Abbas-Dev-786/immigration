// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { CandidateInspector } from "@/components/workspace/candidate-inspector"
import type { AttributeFactRow, CandidateWithEvidence } from "@/lib/types"

const {
  apiRequestMock,
  TestApiClientError,
  attributeComparisonProps,
  crossExaminationPanelProps,
} = vi.hoisted(() => {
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

  return {
    apiRequestMock: vi.fn(),
    TestApiClientError,
    attributeComparisonProps: [] as Array<{
      readonly candidate: unknown
    }>,
    crossExaminationPanelProps: [] as Array<{
      readonly candidateId: string
      readonly factsById: unknown
    }>,
  }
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
  AttributeComparison: (props: { candidate: unknown }) => {
    attributeComparisonProps.push(props)
    return <div data-testid="attribute-comparison" />
  },
}))

vi.mock("@/components/workspace/cross-examination-panel", () => ({
  CrossExaminationPanel: (props: {
    candidateId: string
    factsById: unknown
  }) => {
    crossExaminationPanelProps.push(props)
    return <div data-testid="cross-examination-panel" />
  },
}))

function fact(
  id: string,
  mentionId: string,
  rawValue: string
): AttributeFactRow {
  return {
    id,
    person_mention_id: mentionId,
    attribute_type: "name",
    raw_value: rawValue,
    normalized_value: rawValue,
    normalization_method: "identity",
    calendar_system: null,
    identifier_type: null,
    relationship_role: null,
    relationship_person: null,
    source_page: 1,
    source_quote: `Full name: ${rawValue}`,
    source_locator_status: "verified",
    ambiguity_status: "none",
    extraction_model_id: "test-extraction-model",
    created_at: "2026-12-18T09:00:00.000Z",
  }
}

const factA = fact("fact-a", "mention-a", "Demo Person")
const factB = fact("fact-b", "mention-b", "Demo Person")
const factsById = new Map<string, AttributeFactRow>([
  [factA.id, factA],
  [factB.id, factB],
])

function mention(
  key: "a" | "b",
  filename: string,
  facts: AttributeFactRow[]
): CandidateWithEvidence["mentionA"] {
  return {
    id: `mention-${key}`,
    mentionKey: key,
    displayName: "Demo Person",
    roleInDocument: "applicant",
    documentId: `document-${key}`,
    documentFilename: filename,
    facts,
  }
}

function candidate(overrides = {}): CandidateWithEvidence {
  return {
    id: "candidate-1",
    caseId: "case-1",
    rankingScore: 86.5,
    rankingBreakdown: {
      configVersion: "demo-config-v1",
      coverage: 0.75,
      groups: {
        name: { state: "agree", weight: 40, earned: 40, method: "exact" },
        dob: {
          state: "possible_equivalent",
          weight: 30,
          earned: 20,
          method: "partial_date",
        },
        document_id: {
          state: "conflict",
          weight: 12,
          earned: 0,
          method: "normalized_compare",
        },
      },
    },
    reviewLabel: "mixed_evidence_needs_review",
    reviewStatus: "needs_review",
    conflictCount: 2,
    explanation: "The records share a matching full name.",
    explanationFactIds: ["fact-a"],
    explanationStatus: "valid",
    mentionA: mention("a", "birth-record.pdf", [factA]),
    mentionB: mention("b", "passport.pdf", [factB]),
    evidence: [],
    reviewEvents: [
      {
        id: "review-event-1",
        action: "reopened",
        note: "Needs another source check.",
        actorEmail: "reviewer@example.test",
        previousStatus: "deferred",
        newStatus: "needs_review",
        createdAt: "2026-12-18T10:00:00.000Z",
      },
    ],
    ...overrides,
  }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  attributeComparisonProps.length = 0
  crossExaminationPanelProps.length = 0
})

describe("CandidateInspector", () => {
  it("shows orientation guidance when no candidate is selected", () => {
    render(<CandidateInspector candidate={null} factsById={new Map()} />)

    expect(
      screen.getByText(
        "Select a candidate link to inspect its evidence, run a cross-examination, and record a decision."
      )
    ).toBeVisible()
    expect(
      screen.getByText(/No records are merged automatically/)
    ).toBeVisible()
  })

  it("renders all inspector sections and delegates to existing behavior", () => {
    const selected = candidate()

    render(<CandidateInspector candidate={selected} factsById={factsById} />)

    expect(screen.getAllByText("birth-record.pdf ↔ passport.pdf")).toHaveLength(
      2
    )
    expect(screen.getByText("Match ranking score")).toBeVisible()
    expect(screen.getByText("86.5")).toBeVisible()
    const verdictSection = screen.getByRole("region", { name: "Verdict" })
    expect(verdictSection).toHaveTextContent("Coverage 75%")
    expect(verdictSection).toHaveTextContent("Conflicts 2")
    expect(screen.getByText("2 explicit conflicts")).toBeVisible()
    expect(
      screen.getByText("The records share a matching full name.")
    ).toBeVisible()
    expect(screen.getByText("Name: Demo Person")).toBeVisible()

    expect(screen.getByRole("region", { name: "Verdict" })).toBeVisible()
    expect(
      screen.getByRole("region", { name: "Evidence comparison" })
    ).toBeVisible()
    expect(screen.getByRole("region", { name: "Courtroom" })).toBeVisible()
    expect(screen.getByRole("region", { name: "Human decision" })).toBeVisible()
    expect(screen.getByRole("region", { name: "Review history" })).toBeVisible()

    expect(attributeComparisonProps).toEqual([{ candidate: selected }])
    expect(crossExaminationPanelProps).toEqual([
      { candidateId: "candidate-1", factsById },
    ])

    expect(screen.getByRole("button", { name: "Accept" })).toBeVisible()
    expect(screen.getByRole("button", { name: "Reject" })).toBeVisible()
    expect(screen.getByRole("button", { name: "Defer" })).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Review history" }))
    expect(screen.getByRole("region", { name: "Review history" })).toBeVisible()
    expect(screen.getByText("Reopened")).toBeVisible()
    expect(screen.getByText("Needs another source check.")).toBeVisible()
    expect(
      screen.getByText(/Links are provisional hypotheses until reviewed/)
    ).toBeVisible()
  })

  it("wraps a long unbroken AI explanation safely", () => {
    const longExplanation = "Supporting-evidence".repeat(36)
    const selected = candidate({
      explanation: longExplanation,
    })

    render(<CandidateInspector candidate={selected} factsById={factsById} />)

    const explanation = screen.getByText(longExplanation)
    expect(explanation).toBeVisible()
    expect(explanation.className).toContain("break-words")
  })

  it("shows the rejected AI summary state without an ungrounded argument", () => {
    const selected = candidate({
      explanation: "This summary should not be displayed.",
      explanationFactIds: ["fact-a"],
      explanationStatus: "rejected",
    })

    render(<CandidateInspector candidate={selected} factsById={factsById} />)

    expect(
      screen.getByText(
        "The AI summary was rejected because it cited unsupported evidence. The deterministic comparison above remains authoritative."
      )
    ).toBeVisible()
    expect(
      screen.queryByText("This summary should not be displayed.")
    ).not.toBeInTheDocument()
  })

  it("shows the not-generated AI summary state without an argument", () => {
    const selected = candidate({
      explanation: "This summary should not be displayed.",
      explanationFactIds: [],
      explanationStatus: "not_generated",
    })

    render(<CandidateInspector candidate={selected} factsById={factsById} />)

    expect(
      screen.getByText(
        "No AI summary generated yet. Deterministic comparison results are shown above."
      )
    ).toBeVisible()
    expect(
      screen.queryByText("This summary should not be displayed.")
    ).not.toBeInTheDocument()
  })

  it("wraps long review-history actor and timestamp metadata safely", () => {
    const longActor =
      "reviewer-with-an-extremely-long-unbroken-email-address".repeat(4)
    const selected = candidate({
      reviewEvents: [
        {
          ...candidate().reviewEvents[0],
          actorEmail: longActor,
        },
      ],
    })

    render(<CandidateInspector candidate={selected} factsById={factsById} />)
    fireEvent.click(screen.getByRole("button", { name: "Review history" }))

    const metadata = screen.getByText(
      (_, element) =>
        element?.tagName === "SPAN" &&
        element.textContent?.includes(longActor) === true
    )
    expect(metadata).toBeVisible()
    expect(metadata.className).toContain("break-words")
  })

  it("isolates reviewer-note state when the selected candidate changes", () => {
    const first = candidate()
    const second = candidate({
      id: "candidate-2",
      reviewEvents: [],
    })
    const view = render(
      <CandidateInspector candidate={first} factsById={factsById} />
    )

    const note = screen.getByRole("textbox", {
      name: "Reviewer note (optional)",
    })
    fireEvent.change(note, { target: { value: "First candidate note" } })
    expect(note).toHaveValue("First candidate note")

    view.rerender(
      <CandidateInspector candidate={second} factsById={factsById} />
    )

    const nextNote = screen.getByRole("textbox", {
      name: "Reviewer note (optional)",
    })
    expect(nextNote).toHaveValue("")
  })
})
