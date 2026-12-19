// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { CaseWorkspace } from "@/components/workspace/case-workspace"
import { EvidenceTray } from "@/components/workspace/evidence-tray"
import type {
  AttributeFactRow,
  CandidateEvidenceItem,
  CandidateWithEvidence,
} from "@/lib/types"

vi.mock("@/components/ui/tabs", () => ({
  Tabs: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TabsContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  TabsList: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  TabsTrigger: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}))

vi.mock("@/components/workspace/audit-timeline", () => ({
  AuditTimeline: () => <div data-testid="audit-timeline" />,
}))

vi.mock("@/components/workspace/candidate-inspector", () => ({
  CandidateInspector: () => <div data-testid="candidate-inspector" />,
}))

vi.mock("@/components/workspace/candidate-table", () => ({
  CandidateTable: ({
    candidates,
    onSelectCandidate,
  }: {
    readonly candidates: ReadonlyArray<{ readonly id: string }>
    readonly onSelectCandidate: (candidateId: string) => void
  }) => (
    <div data-testid="candidate-table">
      {candidates.map((candidate) => (
        <button
          key={candidate.id}
          type="button"
          onClick={() => onSelectCandidate(candidate.id)}
        >
          Select {candidate.id}
        </button>
      ))}
    </div>
  ),
}))

vi.mock("@/components/workspace/case-workspace-panel", () => ({
  CaseWorkspacePanel: () => <div data-testid="case-workspace-panel" />,
}))

vi.mock("@/components/workspace/evidence-graph", () => ({
  EvidenceGraph: ({
    candidates,
    onSelectCandidate,
  }: {
    readonly candidates: ReadonlyArray<{ readonly id: string }>
    readonly onSelectCandidate: (candidateId: string) => void
  }) => (
    <div data-testid="evidence-graph">
      {candidates.map((candidate) => (
        <button
          key={candidate.id}
          type="button"
          onClick={() => onSelectCandidate(candidate.id)}
        >
          Graph {candidate.id}
        </button>
      ))}
    </div>
  ),
}))

vi.mock("@/components/workspace/run-history", () => ({
  RunHistory: () => <div data-testid="run-history" />,
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function makeFact(
  overrides: Partial<AttributeFactRow> &
    Pick<AttributeFactRow, "id" | "person_mention_id" | "raw_value">
): AttributeFactRow {
  return {
    attribute_type: "name",
    normalized_value: null,
    normalization_method: "identity",
    calendar_system: null,
    identifier_type: null,
    relationship_role: null,
    relationship_person: null,
    source_page: null,
    source_quote: null,
    source_locator_status: "verified",
    ambiguity_status: "none",
    extraction_model_id: "test-extraction-model",
    created_at: "2026-12-18T09:00:00.000Z",
    ...overrides,
  }
}

function makeMention(
  key: "a" | "b",
  overrides: Partial<CandidateWithEvidence["mentionA"]> = {}
): CandidateWithEvidence["mentionA"] {
  return {
    id: `mention-${key}`,
    mentionKey: key,
    displayName: "Demo Person",
    roleInDocument: "applicant",
    documentId: `document-${key}`,
    documentFilename:
      key === "a" ? "D1-passport-extract.pdf" : "D7-birth-record.pdf",
    facts: [],
    ...overrides,
  }
}

function makeEvidence(
  overrides: Partial<CandidateEvidenceItem> &
    Pick<CandidateEvidenceItem, "id" | "attributeType">
): CandidateEvidenceItem {
  return {
    factAId: null,
    factBId: null,
    comparisonStatus: "missing",
    comparisonMethod: "no_facts",
    details: {},
    ...overrides,
  }
}

function makeCandidate(
  overrides: Partial<CandidateWithEvidence> = {}
): CandidateWithEvidence {
  return {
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
    mentionA: makeMention("a"),
    mentionB: makeMention("b"),
    evidence: [],
    reviewEvents: [],
    ...overrides,
  }
}

const nameFactA = makeFact({
  id: "fact-name-a",
  person_mention_id: "mention-a",
  attribute_type: "name",
  raw_value: "DOE, JANE",
  normalized_value: "jane doe",
  source_quote: "Surname: DOE / Given names: JANE",
  source_page: 2,
})
const nameFactB = makeFact({
  id: "fact-name-b",
  person_mention_id: "mention-b",
  attribute_type: "name",
  raw_value: "Jane Doe",
  normalized_value: "jane doe",
  source_quote: "Child's name: Jane Doe",
  source_page: 1,
})
const dobFactA = makeFact({
  id: "fact-dob-a",
  person_mention_id: "mention-a",
  attribute_type: "dob",
  raw_value: "12/03/1990",
  normalized_value: "1990-03-12",
  source_quote: "Date of birth: 12/03/1990",
  source_page: 2,
})
const dobFactB = makeFact({
  id: "fact-dob-b",
  person_mention_id: "mention-b",
  attribute_type: "dob",
  raw_value: "12 March 1990",
  normalized_value: "1990-03-12",
  source_quote: "Born on 12 March 1990",
  source_page: 1,
})

const janeCandidate = makeCandidate({
  id: "candidate-jane",
  mentionA: makeMention("a", {
    displayName: "JANE DOE",
    documentFilename: "D1-passport-extract.pdf",
    facts: [nameFactA, dobFactA],
  }),
  mentionB: makeMention("b", {
    displayName: "Jane Doe",
    documentFilename: "D7-birth-record.pdf",
    facts: [nameFactB, dobFactB],
  }),
  evidence: [
    makeEvidence({
      id: "evidence-name",
      attributeType: "name",
      factAId: nameFactA.id,
      factBId: nameFactB.id,
      comparisonStatus: "agree",
      comparisonMethod: "name_exact_after_normalization",
    }),
    makeEvidence({
      id: "evidence-dob",
      attributeType: "dob",
      factAId: dobFactA.id,
      factBId: dobFactB.id,
      comparisonStatus: "possible_equivalent",
      comparisonMethod: "date_calendar_converted",
    }),
  ],
})

const johnFactA = makeFact({
  id: "fact-john-a",
  person_mention_id: "mention-a",
  raw_value: "JOHN SMITH",
  normalized_value: "john smith",
  source_quote: "Applicant: JOHN SMITH",
  source_page: 3,
})
const johnFactB = makeFact({
  id: "fact-john-b",
  person_mention_id: "mention-b",
  raw_value: "JON SMITH",
  normalized_value: "jon smith",
  source_quote: "Name: JON SMITH",
  source_page: 4,
})

const johnCandidate = makeCandidate({
  id: "candidate-john",
  mentionA: makeMention("a", {
    displayName: "JOHN SMITH",
    documentFilename: "D2-visa-form.pdf",
    facts: [johnFactA],
  }),
  mentionB: makeMention("b", {
    displayName: "JON SMITH",
    documentFilename: "D5-birth-certificate.pdf",
    facts: [johnFactB],
  }),
  evidence: [
    makeEvidence({
      id: "evidence-john-name",
      attributeType: "name",
      factAId: johnFactA.id,
      factBId: johnFactB.id,
      comparisonStatus: "conflict",
      comparisonMethod: "name_exact_after_normalization",
    }),
  ],
})

describe("EvidenceTray", () => {
  it("hides guidance when no candidate is selected", () => {
    render(
      <EvidenceTray
        candidate={null}
        isOpen={true}
        onOpenChange={() => undefined}
      />
    )

    expect(screen.queryByRole("region", { name: "Evidence tray" })).toBeNull()
    expect(screen.queryByText("Evidence tray")).toBeNull()
  })

  it("shows deterministic evidence for the selected candidate when open", () => {
    render(
      <EvidenceTray
        candidate={janeCandidate}
        isOpen={true}
        onOpenChange={() => undefined}
      />
    )

    const region = screen.getByRole("region", { name: "Evidence tray" })
    expect(region).toBeVisible()

    // Orientation: which pair, whose names, and which attributes are covered.
    expect(within(region).getByText("D1 ↔ D7")).toBeVisible()
    expect(within(region).getByText("JANE DOE ↔ Jane Doe")).toBeVisible()
    expect(within(region).getByText("Name · Date of birth")).toBeVisible()

    // Every value is clearly labelled as deterministic evidence.
    expect(within(region).getByText("Deterministic evidence")).toBeVisible()
    expect(
      within(region).getByText(
        "Deterministic evidence — read directly from extracted facts. Not AI-generated and not an identity determination."
      )
    ).toBeVisible()

    // Deterministic comparison state and method per attribute.
    expect(within(region).getByText("Agrees")).toBeVisible()
    expect(within(region).getByText("Possible equivalent")).toBeVisible()
    expect(
      within(region).getByText("Method: name exact after normalization")
    ).toBeVisible()
    expect(
      within(region).getByText("Method: date calendar converted")
    ).toBeVisible()

    // Raw values, normalized values, source quotes and page numbers.
    expect(within(region).getByText("DOE, JANE")).toBeVisible()
    expect(within(region).getByText("Jane Doe")).toBeVisible()
    expect(within(region).getByText("12/03/1990")).toBeVisible()
    expect(within(region).getByText("12 March 1990")).toBeVisible()
    expect(within(region).getAllByText("jane doe")).toHaveLength(2)
    expect(within(region).getAllByText("1990-03-12")).toHaveLength(2)
    expect(
      within(region).getByText("“Surname: DOE / Given names: JANE”")
    ).toBeVisible()
    expect(within(region).getByText("“Born on 12 March 1990”")).toBeVisible()
    expect(within(region).getAllByText("p. 2")).toHaveLength(2)
    expect(within(region).getAllByText("p. 1")).toHaveLength(2)

    // Each of the two records exposes every deterministic field label.
    expect(within(region).getAllByText("Raw value")).toHaveLength(4)
    expect(within(region).getAllByText("Normalized value")).toHaveLength(4)
    expect(within(region).getAllByText("Source quote")).toHaveLength(4)
    expect(within(region).getAllByText("Page")).toHaveLength(4)

    // Both records are named with their source documents on every row.
    expect(
      within(region).getAllByText("A · D1-passport-extract.pdf · applicant")
    ).toHaveLength(2)
    expect(
      within(region).getAllByText("B · D7-birth-record.pdf · applicant")
    ).toHaveLength(2)
  })

  it("collapses and expands through a keyboard-reachable native button", () => {
    const onOpenChange = vi.fn()
    const { rerender } = render(
      <EvidenceTray
        candidate={janeCandidate}
        isOpen={true}
        onOpenChange={onOpenChange}
      />
    )

    const collapse = screen.getByRole("button", { name: "Collapse" })
    expect(collapse).toHaveAttribute("type", "button")
    expect(collapse).toHaveAttribute("tabindex", "0")
    expect(collapse).toHaveAttribute("aria-expanded", "true")
    collapse.focus()
    expect(collapse).toHaveFocus()

    fireEvent.click(collapse)
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false)

    rerender(
      <EvidenceTray
        candidate={janeCandidate}
        isOpen={false}
        onOpenChange={onOpenChange}
      />
    )

    // The header stays as a landmark, but the evidence details are gone.
    expect(screen.getByRole("region", { name: "Evidence tray" })).toBeVisible()
    expect(screen.queryByText("DOE, JANE")).not.toBeInTheDocument()
    expect(screen.queryByText("Raw value")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Collapse" })).toBeNull()

    const expand = screen.getByRole("button", { name: "Expand" })
    expect(expand).toHaveAttribute("aria-expanded", "false")
    fireEvent.click(expand)
    expect(onOpenChange.mock.calls.at(-1)?.[0]).toBe(true)

    rerender(
      <EvidenceTray
        candidate={janeCandidate}
        isOpen={true}
        onOpenChange={onOpenChange}
      />
    )
    expect(screen.getByText("DOE, JANE")).toBeVisible()
  })

  it("orders attribute groups deterministically and surfaces comparison reasons", () => {
    const placeFact = makeFact({
      id: "fact-place-a",
      person_mention_id: "mention-a",
      attribute_type: "place",
      raw_value: "Mumbai",
      normalized_value: "mumbai",
      source_quote: "Place of birth: Mumbai",
      source_page: 2,
    })
    const nameFact = makeFact({
      id: "fact-name-a",
      person_mention_id: "mention-a",
      raw_value: "DOE, JANE",
    })
    const dobFact = makeFact({
      id: "fact-dob-a",
      person_mention_id: "mention-a",
      attribute_type: "dob",
      raw_value: "12/03/1990",
    })
    const candidate = makeCandidate({
      mentionA: makeMention("a", { facts: [placeFact, nameFact, dobFact] }),
      evidence: [
        makeEvidence({
          id: "evidence-place",
          attributeType: "place",
          factAId: placeFact.id,
          comparisonStatus: "missing",
          details: { reason: "Only one record mentions a place." },
        }),
        makeEvidence({
          id: "evidence-dob",
          attributeType: "dob",
          factAId: dobFact.id,
          comparisonStatus: "missing",
        }),
        makeEvidence({
          id: "evidence-name",
          attributeType: "name",
          factAId: nameFact.id,
          comparisonStatus: "missing",
        }),
      ],
    })

    render(
      <EvidenceTray
        candidate={candidate}
        isOpen={true}
        onOpenChange={() => undefined}
      />
    )

    const region = screen.getByRole("region", { name: "Evidence tray" })
    expect(
      within(region)
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent)
    ).toEqual(["Name", "Date of birth", "Place"])
    expect(within(region).getByText("Name · Date of birth · Place")).toBeVisible()
    expect(
      within(region).getByText("Only one record mentions a place.")
    ).toBeVisible()
    expect(within(region).getAllByText("Missing")).toHaveLength(3)
    expect(within(region).getAllByText("Not present in this record.")).toHaveLength(3)
  })

  it("states missing values and missing records explicitly", () => {
    const sparseFact = makeFact({
      id: "fact-sparse",
      person_mention_id: "mention-a",
      attribute_type: "place",
      raw_value: "Mumbai",
      normalized_value: null,
      source_quote: null,
      source_page: null,
    })
    const candidate = makeCandidate({
      mentionA: makeMention("a", { facts: [sparseFact] }),
      evidence: [
        makeEvidence({
          id: "evidence-place",
          attributeType: "place",
          factAId: sparseFact.id,
          factBId: null,
          comparisonStatus: "missing",
          comparisonMethod: "no_facts",
        }),
      ],
    })

    render(
      <EvidenceTray
        candidate={candidate}
        isOpen={true}
        onOpenChange={() => undefined}
      />
    )

    const region = screen.getByRole("region", { name: "Evidence tray" })
    expect(within(region).getByText("Mumbai")).toBeVisible()
    expect(within(region).getByText("Not recorded")).toBeVisible()
    expect(within(region).getByText("No source quote recorded")).toBeVisible()
    expect(within(region).getByText("No page recorded")).toBeVisible()
    expect(within(region).getByText("Not present in this record.")).toBeVisible()
    expect(within(region).getByText("Missing")).toBeVisible()
    expect(within(region).getByText("Method: no facts")).toBeVisible()
  })

  it("shows an honest empty state when no comparison rows exist", () => {
    render(
      <EvidenceTray
        candidate={makeCandidate()}
        isOpen={true}
        onOpenChange={() => undefined}
      />
    )

    const region = screen.getByRole("region", { name: "Evidence tray" })
    expect(
      within(region).getByText("No attribute comparisons recorded")
    ).toBeVisible()
    expect(
      within(region).getByText(
        "No attribute comparisons were recorded for this provisional link."
      )
    ).toBeVisible()
  })

  it("wraps long unbroken filenames, values, and quotes safely", () => {
    const longFilename = `D9-${"very-long-filename-".repeat(8)}.pdf`
    const longRaw = `RAW-${"X".repeat(160)}`
    const longNormalized = `NORMALIZED-${"N".repeat(120)}`
    const longQuote = `QUOTE-${"Q".repeat(160)}`
    const longFact = makeFact({
      id: "fact-long",
      person_mention_id: "mention-a",
      raw_value: longRaw,
      normalized_value: longNormalized,
      source_quote: longQuote,
      source_page: 12,
    })
    const candidate = makeCandidate({
      mentionA: makeMention("a", {
        documentFilename: longFilename,
        facts: [longFact],
      }),
      evidence: [
        makeEvidence({
          id: "evidence-long",
          attributeType: "name",
          factAId: longFact.id,
          comparisonStatus: "missing",
        }),
      ],
    })

    render(
      <EvidenceTray
        candidate={candidate}
        isOpen={true}
        onOpenChange={() => undefined}
      />
    )

    const region = screen.getByRole("region", { name: "Evidence tray" })
    const filenameLine = within(region).getByText(
      (content) => content.includes(longFilename),
      { selector: "p" }
    )
    expect(filenameLine.className).toContain("[overflow-wrap:anywhere]")

    const raw = within(region).getByText(longRaw)
    expect(raw.className).toContain("[overflow-wrap:anywhere]")
    expect(raw.className).toContain("break-words")

    const normalized = within(region).getByText(longNormalized)
    expect(normalized.className).toContain("[overflow-wrap:anywhere]")
    expect(normalized.className).toContain("break-words")

    const quote = within(region).getByText(`“${longQuote}”`)
    expect(quote.className).toContain("[overflow-wrap:anywhere]")
    expect(quote.className).toContain("break-words")
  })

  it("does not mutate candidate data when rendered or toggled", () => {
    const snapshot = structuredClone(janeCandidate)
    const onOpenChange = vi.fn()
    const { rerender } = render(
      <EvidenceTray
        candidate={janeCandidate}
        isOpen={true}
        onOpenChange={onOpenChange}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Collapse" }))
    rerender(
      <EvidenceTray
        candidate={janeCandidate}
        isOpen={false}
        onOpenChange={onOpenChange}
      />
    )

    expect(janeCandidate).toEqual(snapshot)
  })
})

describe("CaseWorkspace evidence tray integration", () => {
  function renderWorkspace() {
    return render(
      <CaseWorkspace
        caseId="case-1"
        documents={[]}
        mentions={[]}
        candidates={[janeCandidate, johnCandidate]}
        runs={[]}
        auditEvents={[]}
      />
    )
  }

  it("hides the tray until a candidate is selected, then opens it automatically", () => {
    renderWorkspace()

    expect(screen.queryByRole("region", { name: "Evidence tray" })).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "Select candidate-jane" }))

    const region = screen.getByRole("region", { name: "Evidence tray" })
    expect(region).toBeVisible()
    expect(within(region).getByText("D1 ↔ D7")).toBeVisible()
    expect(within(region).getByText("DOE, JANE")).toBeVisible()
    expect(
      within(region).getByRole("button", { name: "Collapse" })
    ).toHaveAttribute("aria-expanded", "true")
  })

  it("reopens and swaps evidence without stale values when the candidate changes", () => {
    renderWorkspace()

    fireEvent.click(screen.getByRole("button", { name: "Select candidate-jane" }))
    expect(screen.getByText("DOE, JANE")).toBeVisible()

    // Reviewer collapses the tray for this candidate.
    fireEvent.click(screen.getByRole("button", { name: "Collapse" }))
    expect(screen.queryByText("DOE, JANE")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Expand" })).toBeVisible()

    // Selecting another candidate (from the graph) opens the tray again with
    // that candidate's evidence only.
    fireEvent.click(screen.getByRole("button", { name: "Graph candidate-john" }))

    const region = screen.getByRole("region", { name: "Evidence tray" })
    expect(region).toBeVisible()
    expect(
      within(region).getByRole("button", { name: "Collapse" })
    ).toHaveAttribute("aria-expanded", "true")
    expect(within(region).getByText("D2 ↔ D5")).toBeVisible()
    expect(within(region).getByText("JOHN SMITH")).toBeVisible()
    expect(within(region).getByText("Conflict")).toBeVisible()
    expect(screen.queryByText("DOE, JANE")).not.toBeInTheDocument()
    expect(
      screen.queryByText("“Surname: DOE / Given names: JANE”")
    ).not.toBeInTheDocument()

    // Switching back while open swaps the evidence immediately as well.
    fireEvent.click(screen.getByRole("button", { name: "Select candidate-jane" }))
    expect(screen.getByText("DOE, JANE")).toBeVisible()
    expect(screen.queryByText("JOHN SMITH")).not.toBeInTheDocument()
    expect(screen.getByText("D1 ↔ D7")).toBeVisible()
  })
})
