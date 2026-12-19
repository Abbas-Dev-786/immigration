// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { CandidateTable } from "@/components/workspace/candidate-table"
import type { CandidateWithEvidence } from "@/lib/types"

afterEach(() => {
  cleanup()
})

function makeCandidate(
  id: string,
  options: {
    readonly score: number
    readonly filenameA: string
    readonly filenameB: string
    readonly reviewStatus?: CandidateWithEvidence["reviewStatus"]
    readonly reviewLabel?: string | null
    readonly conflictCount?: number
  }
): CandidateWithEvidence {
  const mention = (side: "A" | "B", filename: string) => ({
    id: `mention-${id}-${side}`,
    mentionKey: `${id}-${side}`,
    displayName: `Person ${side}`,
    roleInDocument: "applicant",
    documentId: `document-${id}-${side}`,
    documentFilename: filename,
    facts: [],
  })

  return {
    id,
    caseId: "case-1",
    rankingScore: options.score,
    rankingBreakdown: {},
    reviewLabel: options.reviewLabel ?? "mixed_evidence_needs_review",
    reviewStatus: options.reviewStatus ?? "needs_review",
    conflictCount: options.conflictCount ?? 0,
    explanation: null,
    explanationFactIds: [],
    explanationStatus: "not_generated",
    mentionA: mention("A", options.filenameA),
    mentionB: mention("B", options.filenameB),
    evidence: [],
    reviewEvents: [],
  }
}

const lowerCandidate = makeCandidate("candidate-low", {
  score: 12.5,
  filenameA: "D1-passport-extract.pdf",
  filenameB: "D7-birth-record.pdf",
})
const higherCandidate = makeCandidate("candidate-high", {
  score: 32,
  filenameA: "D2-residence-permit.pdf",
  filenameB: "D9-school-record.pdf",
  reviewStatus: "accepted_by_reviewer",
  reviewLabel: "high_support_needs_review",
})

describe("CandidateTable", () => {
  it("shows an accessible empty state", () => {
    render(
      <CandidateTable
        candidates={[]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    expect(
      screen.getByRole("heading", { name: "No candidate links yet" })
    ).toBeVisible()
    expect(
      screen.getByText("Run analysis to reconcile the documents.")
    ).toBeVisible()
  })

  it("exposes sortable table semantics while preserving score order", () => {
    render(
      <CandidateTable
        candidates={[lowerCandidate, higherCandidate]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    expect(
      screen.getByRole("heading", { name: "Candidate links" })
    ).toBeVisible()
    expect(screen.getByText("2 links")).toBeVisible()

    const scoreHeader = screen.getByRole("columnheader", {
      name: /match ranking score/i,
    })
    expect(scoreHeader).toHaveAttribute("aria-sort", "descending")
    expect(
      within(screen.getAllByRole("row")[1]).getByText("D2 ↔ D9")
    ).toBeVisible()

    const sortButton = within(scoreHeader).getByRole("button", {
      name: "Sort by match ranking score, lowest first",
    })
    fireEvent.click(sortButton)

    expect(scoreHeader).toHaveAttribute("aria-sort", "ascending")
    expect(
      within(scoreHeader).getByRole("button", {
        name: "Sort by match ranking score, highest first",
      })
    ).toBeVisible()
    expect(
      within(screen.getAllByRole("row")[1]).getByText("D1 ↔ D7")
    ).toBeVisible()
  })

  it("marks the selected row clearly and preserves row selection", () => {
    const onSelectCandidate = vi.fn()
    render(
      <CandidateTable
        candidates={[lowerCandidate, higherCandidate]}
        selectedCandidateId="candidate-low"
        onSelectCandidate={onSelectCandidate}
      />
    )

    const selectedButton = screen.getByRole("button", {
      name: /D1 ↔ D7/,
    })
    const selectedRow = selectedButton.closest("tr")
    expect(selectedButton).toHaveAttribute("aria-pressed", "true")
    expect(selectedRow).toHaveAttribute("data-state", "selected")
    expect(within(selectedRow as HTMLElement).getByText("Selected")).toBeVisible()

    const otherButton = screen.getByRole("button", { name: /D2 ↔ D9/ })
    expect(otherButton).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(otherButton)
    expect(onSelectCandidate).toHaveBeenCalledWith("candidate-high")
  })

  it("renders conflict counts and review states as text-bearing chips", () => {
    const conflictedCandidate = makeCandidate("candidate-conflict", {
      score: 20,
      filenameA: "D3-application.pdf",
      filenameB: "D8-certificate.pdf",
      reviewLabel: "conflicting_evidence",
      conflictCount: 2,
    })

    render(
      <CandidateTable
        candidates={[conflictedCandidate, higherCandidate]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    const conflictChip = screen
      .getByText("2 conflicts")
      .closest('[data-slot="badge"]')
    expect(conflictChip).toHaveClass("text-destructive")
    expect(conflictChip).not.toHaveClass("text-red-800")
    expect(screen.getByText("No conflicts")).toBeVisible()
    expect(screen.getByText("Conflicting evidence")).toBeVisible()
    expect(screen.getByText("Needs review")).toBeVisible()
    expect(screen.getByText("Accepted by reviewer")).toBeVisible()
  })

  it("uses stacked candidate cards below the small breakpoint without a five-column horizontal table", () => {
    render(
      <CandidateTable
        candidates={[lowerCandidate, higherCandidate]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    const table = screen.getByRole("table")
    expect(table).toHaveClass("block", "sm:table")

    const header = table.querySelector("thead")
    expect(header).toHaveClass("hidden", "sm:table-header-group")

    const body = table.querySelector("tbody")
    expect(body).toHaveClass("block", "sm:table-row-group")
    const firstBodyRow = within(body as HTMLElement).getAllByRole("row")[0]
    expect(firstBodyRow).toHaveClass("block", "sm:table-row")

    const cells = within(firstBodyRow).getAllByRole("cell")
    expect(cells).toHaveLength(5)
    expect(cells[0]).toHaveClass("block", "sm:table-cell")
    for (const cell of cells.slice(1)) {
      expect(cell).toHaveClass("flex", "sm:table-cell")
    }

    const scoreLabel = within(cells[1]).getByText("Match ranking score")
    expect(scoreLabel).toHaveAttribute("aria-hidden", "true")
    expect(scoreLabel).toHaveClass("sm:hidden")
    expect(cells[1]).toHaveAttribute(
      "aria-label",
      "Match ranking score: 32.0"
    )
    expect(within(cells[2]).getByText("Evidence label")).toHaveAttribute(
      "aria-hidden",
      "true"
    )
    expect(within(cells[3]).getByText("Conflicts")).toHaveAttribute(
      "aria-hidden",
      "true"
    )
    expect(within(cells[4]).getByText("Review status")).toHaveAttribute(
      "aria-hidden",
      "true"
    )
  })

  it("keeps sorting available outside the hidden table header on mobile layouts", () => {
    render(
      <CandidateTable
        candidates={[lowerCandidate, higherCandidate]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    const mobileSortButton = screen.getByRole("button", {
      name: "Sort score: candidate links by match ranking score, activate to sort lowest first",
    })
    expect(mobileSortButton.closest("thead")).toBeNull()
    expect(mobileSortButton.closest('[data-slot="table"]')).toBeNull()
    expect(mobileSortButton).toHaveAccessibleName(
      "Sort score: candidate links by match ranking score, activate to sort lowest first"
    )
    expect(mobileSortButton).toHaveAccessibleDescription(
      "Sorted: highest first"
    )
    expect(screen.getByRole("status")).toHaveTextContent(
      "Sorted: highest first"
    )

    expect(
      within(screen.getAllByRole("row")[1]).getByText("D2 ↔ D9")
    ).toBeVisible()

    fireEvent.click(mobileSortButton)

    const updatedMobileSortButton = screen.getByRole("button", {
      name: "Sort score: candidate links by match ranking score, activate to sort highest first",
    })
    expect(updatedMobileSortButton).toHaveAccessibleDescription(
      "Sorted: lowest first"
    )
    expect(screen.getByRole("status")).toHaveTextContent(
      "Sorted: lowest first"
    )
    expect(
      within(screen.getAllByRole("row")[1]).getByText("D1 ↔ D7")
    ).toBeVisible()
  })

  it("keeps long filenames readable without changing the visible pair", () => {
    const longFilenameA = `D1-${"a".repeat(150)}.pdf`
    const longFilenameB = `D7-${"b".repeat(150)}.pdf`
    const fullPair = `${longFilenameA} ↔ ${longFilenameB}`
    const longCandidate = makeCandidate("candidate-long", {
      score: 14,
      filenameA: longFilenameA,
      filenameB: longFilenameB,
    })

    render(
      <CandidateTable
        candidates={[longCandidate]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    expect(screen.getByTitle(fullPair)).toBeVisible()
    expect(screen.getByText(fullPair)).toBeVisible()
    expect(screen.getByRole("button", { name: /D1 ↔ D7/ })).toBeVisible()
  })
})

  it("protects primary pair labels when shortDocumentLabel returns long non-D filenames", () => {
    const longFilenameA = `passport-extract-${"a".repeat(140)}.pdf`
    const longFilenameB = `birth-certificate-${"b".repeat(140)}.pdf`
    const fullPair = `${longFilenameA} ↔ ${longFilenameB}`
    const longCandidate = makeCandidate("candidate-long-non-d", {
      score: 14,
      filenameA: longFilenameA,
      filenameB: longFilenameB,
    })

    render(
      <CandidateTable
        candidates={[longCandidate]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    )

    const pairLabels = screen.getAllByText(fullPair)
    expect(pairLabels.length).toBeGreaterThanOrEqual(2)
    for (const label of pairLabels) {
      expect(label).toHaveClass("break-all")
    }
    expect(
      screen.getByRole("button", { name: /passport-extract-/ })
    ).toHaveAttribute("title", fullPair)
  })
