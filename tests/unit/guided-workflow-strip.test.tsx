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
        hasUsableRun={true}
        selectedCandidateId={null}
        hasCrossExamination={false}
        selectedCandidateHasDecision={false}
      />
    )

    expect(screen.getByText("Next: Select a candidate")).toBeVisible()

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

  it("keeps analysis as the next action after a failed run", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={8}
        candidateCount={28}
        hasUsableRun={false}
        selectedCandidateId={null}
        hasCrossExamination={false}
        selectedCandidateHasDecision={false}
      />
    )

    expect(screen.getByText("Next: Run analysis")).toBeVisible()
  })

  it("keeps no-selection guidance for a case with decisions recorded elsewhere", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={8}
        candidateCount={28}
        hasUsableRun={true}
        selectedCandidateId={null}
        hasCrossExamination={false}
        selectedCandidateHasDecision={false}
      />
    )

    expect(screen.getByText("Next: Select a candidate")).toBeVisible()
    expect(screen.queryByText("Next: Export proof pack")).toBeNull()
  })

  it("moves to cross-examination after a candidate is selected", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={8}
        candidateCount={28}
        hasUsableRun={true}
        selectedCandidateId="candidate-1"
        hasCrossExamination={false}
        selectedCandidateHasDecision={false}
      />
    )

    expect(screen.getByText("Next: Cross-examine")).toBeVisible()
    expect(screen.getByText("Record decision")).toBeVisible()
  })

  it("moves from cross-examination to recording the human decision", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={8}
        candidateCount={28}
        hasUsableRun={true}
        selectedCandidateId="candidate-1"
        hasCrossExamination={true}
        selectedCandidateHasDecision={false}
      />
    )

    expect(screen.getByText("Next: Record decision")).toBeVisible()

    const steps = screen.getAllByRole("listitem")
    const decisionStep = steps.find(
      (step) => within(step).queryByText("Record decision") !== null
    )
    expect(decisionStep).toHaveAttribute("aria-current", "step")
    expect(within(decisionStep!).getByText("Next")).toBeVisible()
  })

  it("moves to the proof-pack export after the selected candidate has a decision", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={8}
        candidateCount={28}
        hasUsableRun={true}
        selectedCandidateId="candidate-1"
        hasCrossExamination={true}
        selectedCandidateHasDecision={true}
      />
    )

    expect(screen.getByText("Next: Export proof pack")).toBeVisible()
  })

  it("returns to upload when the case has no documents", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={0}
        candidateCount={0}
        hasUsableRun={false}
        selectedCandidateId={null}
        hasCrossExamination={false}
        selectedCandidateHasDecision={false}
      />
    )

    expect(screen.getByText("Next: Upload documents")).toBeVisible()
  })

  it("wraps steps on mobile instead of scrolling horizontally", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={8}
        candidateCount={28}
        hasUsableRun={true}
        selectedCandidateId={null}
        hasCrossExamination={false}
        selectedCandidateHasDecision={false}
      />
    )

    const stepList = screen.getByRole("list")
    expect(stepList).toHaveClass("flex-wrap")
    expect(stepList).not.toHaveClass("overflow-x-auto")

    for (const step of screen.getAllByRole("listitem")) {
      expect(step).toHaveClass("break-words")
      expect(step).toHaveClass("min-w-0")
    }
  })
})
