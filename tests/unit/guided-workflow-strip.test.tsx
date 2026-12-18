// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { GuidedWorkflowStrip } from "@/components/workspace/guided-workflow-strip"

afterEach(() => {
  cleanup()
})

describe("GuidedWorkflowStrip", () => {
  it("shows the reviewer's next best action and all workflow steps", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={8}
        candidateCount={28}
        hasRun={true}
        selectedCandidateId={null}
        hasDecision={false}
      />
    )

    expect(screen.getByText("Next: Review candidates")).toBeVisible()

    const steps = screen.getAllByRole("listitem")
    expect(steps).toHaveLength(6)
    expect(screen.getByText("Upload documents")).toBeVisible()
    expect(screen.getByText("Run analysis")).toBeVisible()
    expect(screen.getByText("Review candidates")).toBeVisible()
    expect(screen.getByText("Cross-examine")).toBeVisible()
    expect(screen.getByText("Record decision")).toBeVisible()
    expect(screen.getByText("Export proof pack")).toBeVisible()

    const reviewStep = steps.find(
      (step) => within(step).queryByText("Review candidates") !== null
    )
    expect(reviewStep).toHaveAttribute("aria-current", "step")
    expect(within(reviewStep!).getByText("Next")).toBeVisible()
  })

  it("moves the next action to cross-examination after a candidate is selected", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={8}
        candidateCount={28}
        hasRun={true}
        selectedCandidateId="candidate-1"
        hasDecision={false}
      />
    )

    expect(screen.getByText("Next: Cross-examine")).toBeVisible()
    expect(screen.getByText("Record decision")).toBeVisible()
  })

  it("moves to the proof-pack export after a human decision", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={8}
        candidateCount={28}
        hasRun={true}
        selectedCandidateId="candidate-1"
        hasDecision={true}
      />
    )

    expect(screen.getByText("Next: Export proof pack")).toBeVisible()
  })

  it("returns to upload when the case has no documents", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={0}
        candidateCount={0}
        hasRun={false}
        selectedCandidateId={null}
        hasDecision={false}
      />
    )

    expect(screen.getByText("Next: Upload documents")).toBeVisible()
  })
})
