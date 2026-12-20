// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { EvidenceGraph } from "@/components/workspace/evidence-graph"
import type {
  CandidateWithEvidence,
  DocumentRow,
  MentionWithFacts,
} from "@/lib/types"

interface MockFlowNode {
  readonly id: string
  readonly type?: string
  readonly data: Record<string, unknown>
}

interface MockFlowEdge {
  readonly id: string
  readonly source: string
  readonly target: string
  readonly data?: { readonly candidateId?: string }
  readonly selected?: boolean
  readonly style?: { readonly strokeWidth?: number }
  readonly label?: unknown
}

interface MockReactFlowProps {
  readonly nodes: readonly MockFlowNode[]
  readonly edges: readonly MockFlowEdge[]
  readonly nodeTypes?: Readonly<
    Record<
      string,
      (props: { readonly data: Record<string, unknown> }) => React.ReactNode
    >
  >
  readonly onEdgeClick?: (event: unknown, edge: MockFlowEdge) => void
}

const { flowProps } = vi.hoisted(() => ({
  flowProps: [] as MockReactFlowProps[],
}))

vi.mock("@xyflow/react", async () => {
  const React = await import("react")

  return {
    ReactFlow: (props: MockReactFlowProps) => {
      flowProps.push(props)

      return React.createElement(
        "div",
        { "data-testid": "evidence-graph-canvas" },
        props.nodes.map((node) => {
          const NodeComponent =
            node.type !== undefined ? props.nodeTypes?.[node.type] : undefined
          return React.createElement(
            "div",
            { key: node.id, "data-testid": `flow-node-${node.id}` },
            NodeComponent !== undefined
              ? React.createElement(NodeComponent, { data: node.data })
              : String(node.data.label ?? "")
          )
        }),
        props.edges
          .filter((edge) => edge.id.startsWith("candidate-"))
          .map((edge) =>
            React.createElement(
              "button",
              {
                key: edge.id,
                type: "button",
                onClick: () => props.onEdgeClick?.({}, edge),
              },
              edge.data?.candidateId ?? edge.id
            )
          )
      )
    },
    Background: () => null,
    Controls: () => null,
    Handle: () => null,
    MarkerType: { ArrowClosed: "arrowclosed" },
    Position: { Left: "left", Right: "right" },
  }
})

afterEach(() => {
  cleanup()
  flowProps.length = 0
})

function makeDocument(
  id: string,
  filename: string,
  overrides: Partial<DocumentRow> = {}
): DocumentRow {
  return {
    id,
    case_id: "case-1",
    filename,
    mime_type: "application/pdf",
    storage_path: `cases/case-1/${filename}`,
    file_sha256: `sha256:${id}`,
    page_count: 2,
    status: "completed",
    error_code: null,
    error_message: null,
    extraction_run_id: "run-1",
    checklist_item_id: null,
    upload_source: "consultant",
    created_at: "2026-12-18T09:00:00.000Z",
    updated_at: "2026-12-18T09:01:00.000Z",
    ...overrides,
  }
}

function makeMention(
  id: string,
  filename: string,
  overrides: Partial<MentionWithFacts> = {}
): MentionWithFacts {
  return {
    id,
    documentId: `document-${id}`,
    documentFilename: filename,
    mentionKey: id,
    roleInDocument: "applicant",
    displayName: `Person ${id}`,
    extractionStatus: "complete",
    facts: [],
    ...overrides,
  }
}

function makeCandidate(
  id: string,
  mentionAId: string,
  mentionBId: string,
  overrides: Partial<CandidateWithEvidence> = {}
): CandidateWithEvidence {
  const mention = (mentionId: string, suffix: string) => ({
    id: mentionId,
    mentionKey: mentionId,
    displayName: `Person ${mentionId}`,
    roleInDocument: "applicant",
    documentId: `document-${mentionId}`,
    documentFilename: `D${suffix}-record.pdf`,
    facts: [],
  })

  return {
    id,
    caseId: "case-1",
    rankingScore: 18,
    rankingBreakdown: {},
    reviewLabel: "mixed_evidence_needs_review",
    reviewStatus: "needs_review",
    conflictCount: 0,
    explanation: null,
    explanationFactIds: [],
    explanationStatus: "not_generated",
    mentionA: mention(mentionAId, "1"),
    mentionB: mention(mentionBId, "7"),
    evidence: [],
    reviewEvents: [],
    ...overrides,
  }
}

const documentA = makeDocument("document-mention-a", "D1-passport-extract.pdf")
const documentB = makeDocument("document-mention-b", "D7-birth-record.pdf")
const documentC = makeDocument("document-mention-c", "D9-school-record.pdf")
const mentionA = makeMention("mention-a", documentA.filename)
const mentionB = makeMention("mention-b", documentB.filename)
const mentionC = makeMention("mention-c", documentC.filename)
const needsReviewCandidate = makeCandidate(
  "candidate-needs-review",
  "mention-a",
  "mention-b",
  {
    reviewStatus: "needs_review",
    rankingScore: 18,
  }
)
const acceptedCandidate = makeCandidate(
  "candidate-accepted",
  "mention-a",
  "mention-c",
  {
    reviewStatus: "accepted_by_reviewer",
    rankingScore: 34,
    reviewLabel: "high_support_needs_review",
  }
)

describe("EvidenceGraph", () => {
  it("shows an accessible empty state", () => {
    render(
      <EvidenceGraph
        documents={[]}
        mentions={[]}
        candidates={[]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    expect(
      screen.getByRole("heading", { name: "No person mentions yet" })
    ).toBeVisible()
    expect(
      screen.getByText(
        "Run analysis to extract mentions and build the evidence graph."
      )
    ).toBeVisible()
  })

  it("exposes an accessible filter group and readable legend", () => {
    render(
      <EvidenceGraph
        documents={[documentA, documentB, documentC]}
        mentions={[mentionA, mentionB, mentionC]}
        candidates={[needsReviewCandidate, acceptedCandidate]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    const filterGroup = screen.getByRole("group", {
      name: "Filter candidate links by review status",
    })
    expect(
      within(filterGroup)
        .getAllByRole("button")
        .map((button) => button.textContent)
    ).toEqual(["All", "Needs review", "Accepted", "Rejected", "Deferred"])
    expect(
      within(filterGroup).getByRole("button", { name: "All" })
    ).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByText("Showing 2 of 2 candidate links")).toBeVisible()

    const legend = screen.getByRole("region", { name: "Graph legend" })
    for (const label of [
      "Needs review",
      "Accepted",
      "Rejected",
      "Deferred",
      "Conflicting evidence",
    ]) {
      expect(within(legend).getByText(label)).toBeVisible()
    }
    expect(
      within(legend).getByText("Line width = match ranking score")
    ).toBeVisible()
  })

  it("labels each candidate edge with visible review status text and score", () => {
    render(
      <EvidenceGraph
        documents={[documentA, documentB, documentC]}
        mentions={[mentionA, mentionB, mentionC]}
        candidates={[needsReviewCandidate, acceptedCandidate]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    const latestProps = flowProps.at(-1)
    const needsReviewEdge = latestProps?.edges.find(
      (edge) => edge.id === "candidate-candidate-needs-review"
    )
    const acceptedEdge = latestProps?.edges.find(
      (edge) => edge.id === "candidate-candidate-accepted"
    )

    expect(needsReviewEdge?.label).toContain("Needs review")
    expect(needsReviewEdge?.label).toContain("18")
    expect(acceptedEdge?.label).toContain("Accepted")
    expect(acceptedEdge?.label).toContain("34")
  })

  it("filters candidate edges and keeps selection behavior intact", () => {
    const onSelectCandidate = vi.fn()
    render(
      <EvidenceGraph
        documents={[documentA, documentB, documentC]}
        mentions={[mentionA, mentionB, mentionC]}
        candidates={[needsReviewCandidate, acceptedCandidate]}
        selectedCandidateId={null}
        onSelectCandidate={onSelectCandidate}
      />
    )

    const filterGroup = screen.getByRole("group", {
      name: "Filter candidate links by review status",
    })
    fireEvent.click(
      within(filterGroup).getByRole("button", { name: "Accepted" })
    )

    expect(screen.getByText("Showing 1 of 2 candidate links")).toBeVisible()
    const latestProps = flowProps.at(-1)
    expect(
      latestProps?.edges
        .filter((edge) => edge.id.startsWith("candidate-"))
        .map((edge) => edge.id)
    ).toEqual(["candidate-candidate-accepted"])

    fireEvent.click(screen.getByRole("button", { name: "candidate-accepted" }))
    expect(onSelectCandidate).toHaveBeenCalledWith("candidate-accepted")
  })

  it("gives the selected candidate a stronger edge and node treatment", () => {
    render(
      <EvidenceGraph
        documents={[documentA, documentB, documentC]}
        mentions={[mentionA, mentionB, mentionC]}
        candidates={[needsReviewCandidate, acceptedCandidate]}
        selectedCandidateId="candidate-accepted"
        onSelectCandidate={() => undefined}
      />
    )

    const latestProps = flowProps.at(-1)
    const selectedEdge = latestProps?.edges.find(
      (edge) => edge.id === "candidate-candidate-accepted"
    )
    const otherEdge = latestProps?.edges.find(
      (edge) => edge.id === "candidate-candidate-needs-review"
    )
    expect(selectedEdge?.selected).toBe(true)
    expect(selectedEdge?.style?.strokeWidth).toBeGreaterThan(
      otherEdge?.style?.strokeWidth ?? 0
    )

    expect(
      latestProps?.nodes.find((node) => node.id === "mention-a")?.data
        .isSelected
    ).toBe(true)
    expect(screen.getAllByText("Selected pair").length).toBeGreaterThan(0)
  })

  it("clears selected-pair highlighting and explains when the active filter hides the selected link", () => {
    render(
      <EvidenceGraph
        documents={[documentA, documentB, documentC]}
        mentions={[mentionA, mentionB, mentionC]}
        candidates={[needsReviewCandidate, acceptedCandidate]}
        selectedCandidateId="candidate-accepted"
        onSelectCandidate={() => undefined}
      />
    )

    expect(
      flowProps.at(-1)?.nodes.find((node) => node.id === "mention-a")?.data
        .isSelected
    ).toBe(true)

    const filterGroup = screen.getByRole("group", {
      name: "Filter candidate links by review status",
    })
    fireEvent.click(
      within(filterGroup).getByRole("button", { name: "Needs review" })
    )

    const filteredProps = flowProps.at(-1)
    expect(
      filteredProps?.edges.some(
        (edge) => edge.id === "candidate-candidate-accepted"
      )
    ).toBe(false)
    expect(
      filteredProps?.nodes.find((node) => node.id === "mention-a")?.data
        .isSelected
    ).toBe(false)
    expect(screen.queryByText("Selected pair")).toBeNull()
    expect(
      screen.getByText("Selected link is hidden by this filter.")
    ).toBeVisible()

    fireEvent.click(within(filterGroup).getByRole("button", { name: "All" }))
    expect(
      flowProps.at(-1)?.nodes.find((node) => node.id === "mention-a")?.data
        .isSelected
    ).toBe(true)
    expect(
      screen.queryByText("Selected link is hidden by this filter.")
    ).toBeNull()
  })

  it("distinguishes graph disclosure buttons by node label and source document", () => {
    const docA = makeDocument("document-a", "D1-passport.pdf")
    const docB = makeDocument("document-b", "D7-birth-record.pdf")
    const mentionA = makeMention("mention-a", docA.filename, {
      documentId: docA.id,
      displayName: "Jane Doe",
    })
    const mentionB = makeMention("mention-b", docB.filename, {
      documentId: docB.id,
      displayName: "John Smith",
    })

    render(
      <EvidenceGraph
        documents={[docA, docB]}
        mentions={[mentionA, mentionB]}
        candidates={[]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    expect(
      screen.getByRole("button", {
        name: "Show full document filename: D1",
      })
    ).toBeVisible()
    expect(
      screen.getByRole("button", {
        name: "Show full document filename: D7",
      })
    ).toBeVisible()
    expect(
      screen.getByRole("button", {
        name: "Show full details: Jane Doe — D1",
      })
    ).toBeVisible()
    expect(
      screen.getByRole("button", {
        name: "Show full details: John Smith — D7",
      })
    ).toBeVisible()
    expect(screen.getAllByRole("button", { name: /Show full/ }).length).toBe(4)
  })

  it("keeps full long node values available while truncating their visual labels", () => {
    const longName = `Alexandria-${"A".repeat(140)}`
    const longFilename = `D1-${"b".repeat(160)}.pdf`
    const longDocument = makeDocument("document-long", longFilename)
    const longMention = makeMention("mention-long", longFilename, {
      documentId: longDocument.id,
      displayName: longName,
    })

    render(
      <EvidenceGraph
        documents={[longDocument]}
        mentions={[longMention]}
        candidates={[]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    expect(screen.getByTitle(longFilename)).toBeVisible()
    expect(
      screen.getByTitle(new RegExp(`^${longName} — applicant —`))
    ).toBeVisible()

    const documentDisclosure = screen.getByRole("button", {
      name: "Show full document filename: D1",
    })
    documentDisclosure.focus()
    expect(documentDisclosure).toHaveFocus()
    expect(documentDisclosure).toHaveAttribute("aria-expanded", "false")
    expect(
      screen.queryByRole("note", {
        name: "Full document filename: D1",
      })
    ).toBeNull()

    fireEvent.click(documentDisclosure)
    expect(documentDisclosure).toHaveAttribute("aria-expanded", "true")
    const documentNote = screen.getByRole("note", {
      name: "Full document filename: D1",
    })
    expect(documentNote).toBeVisible()
    expect(documentNote).toHaveTextContent(longFilename)

    const mentionDisclosure = screen.getByRole("button", {
      name: `Show full details: ${longName} — D1`,
    })
    fireEvent.click(mentionDisclosure)
    const mentionNote = screen.getByRole("note", {
      name: `Full mention details: ${longName} — D1`,
    })
    expect(mentionNote).toBeVisible()
    expect(mentionNote).toHaveTextContent(longName)
    expect(mentionNote).toHaveTextContent(longFilename)
  })
})
