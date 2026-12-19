// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ProcessControls } from "@/components/workspace/process-controls"
import type { ProcessRunState, RunSummary } from "@/hooks/use-process-run"

const setModeMock = vi.fn()
const startRunMock = vi.fn().mockResolvedValue(undefined)

function runState(
  overrides: Partial<ProcessRunState> = {}
): ProcessRunState {
  return {
    isRunning: false,
    mode: "concurrent",
    setMode: setModeMock,
    startRun: startRunMock,
    summary: null,
    errorMessage: null,
    documentStatuses: {},
    ...overrides,
  }
}

function runSummary(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    runId: "run-1",
    status: "partial",
    durationMs: 12_500,
    documentsCompleted: 3,
    documentsFailed: 1,
    candidates: 12,
    conflicts: 4,
    explanationsValid: 10,
    ...overrides,
  }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("ProcessControls", () => {
  it("shows an accessible empty state when no documents can be analyzed", () => {
    render(<ProcessControls runState={runState()} documentCount={0} />)

    expect(screen.getByText("No documents ready")).toBeVisible()
    expect(
      screen.getByText("Upload at least one document before running analysis.")
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Run analysis" })
    ).toBeDisabled()

    const status = screen.getByRole("status", { name: "Analysis status" })
    expect(status).toHaveAttribute("aria-live", "polite")
    expect(status).toHaveTextContent(
      "Add at least one document before running analysis."
    )
  })

  it("exposes a text-and-state run mode control", () => {
    render(<ProcessControls runState={runState()} documentCount={2} />)

    const group = screen.getByRole("group", { name: "Run mode" })
    const concurrent = within(group).getByRole("button", {
      name: /Concurrent/,
    })
    const sequential = within(group).getByRole("button", {
      name: /Sequential/,
    })

    expect(concurrent).toHaveAttribute("aria-pressed", "true")
    expect(sequential).toHaveAttribute("aria-pressed", "false")
    const activeHint = within(concurrent).getByText(
      "Several documents in flight"
    )
    expect(activeHint).toBeVisible()
    expect(activeHint).toHaveClass("text-primary-foreground")
    expect(activeHint).not.toHaveClass("text-primary-foreground/80")
    expect(
      within(sequential).getByText("One at a time for benchmarking")
    ).toBeVisible()

    fireEvent.click(sequential)
    expect(setModeMock).toHaveBeenCalledWith("sequential")
  })

  it("preserves reprocess and run behavior", () => {
    render(<ProcessControls runState={runState()} documentCount={2} />)

    fireEvent.click(screen.getByRole("button", { name: "Run analysis" }))
    expect(startRunMock).toHaveBeenCalledWith({ forceReprocess: false })

    const reprocess = screen.getByRole("checkbox", {
      name: "Reprocess completed documents",
    })
    fireEvent.click(reprocess)
    expect(reprocess).toHaveAttribute("aria-checked", "true")

    fireEvent.click(screen.getByRole("button", { name: "Run analysis" }))
    expect(startRunMock).toHaveBeenLastCalledWith({ forceReprocess: true })
  })

  it("provides a named live status and accessible progress while running", () => {
    render(
      <ProcessControls
        runState={runState({
          isRunning: true,
          documentStatuses: {
            "document-1": { status: "processing", errorMessage: null },
            "document-2": { status: "completed", errorMessage: null },
            "document-3": {
              status: "failed",
              errorMessage: "Extraction timed out.",
            },
          },
        })}
        documentCount={3}
      />
    )

    const status = screen.getByRole("status", { name: "Analysis status" })
    expect(status).toHaveTextContent(
      "Processing active documents: 1 in flight, 2 finished."
    )

    const progress = screen.getByRole("progressbar", {
      name: "Analysis progress",
    })
    expect(progress).toHaveAttribute("aria-valuetext", "1 in flight, 2 finished")
    expect(progress).toHaveAttribute("data-indeterminate")
    expect(progress).not.toHaveAttribute("aria-valuenow")

    const runButton = screen.getByRole("button", {
      name: "Running analysis…",
    })
    expect(runButton).toBeDisabled()
    expect(runButton).toHaveAttribute("aria-busy", "true")

    for (const modeButton of screen
      .getByRole("group", { name: "Run mode" })
      .querySelectorAll("button")) {
      expect(modeButton).toBeDisabled()
    }
  })

  it("uses indeterminate current-workload progress when completed documents are skipped", () => {
    const { rerender } = render(
      <ProcessControls
        runState={runState({
          isRunning: true,
          documentStatuses: {
            "document-2": { status: "processing", errorMessage: null },
          },
        })}
        documentCount={4}
      />
    )

    const status = screen.getByRole("status", { name: "Analysis status" })
    expect(status).toHaveTextContent(
      "Processing active documents: 1 in flight, 0 finished."
    )
    expect(status).not.toHaveTextContent("0 of 4")

    let progress = screen.getByRole("progressbar", {
      name: "Analysis progress",
    })
    expect(progress).toHaveAttribute("aria-valuetext", "1 in flight, 0 finished")
    expect(progress).toHaveAttribute("data-indeterminate")
    expect(progress).not.toHaveAttribute("aria-valuenow")

    rerender(
      <ProcessControls
        runState={runState({
          isRunning: true,
          documentStatuses: {
            "document-2": { status: "completed", errorMessage: null },
            "document-3": { status: "completed", errorMessage: null },
            "document-4": { status: "completed", errorMessage: null },
          },
        })}
        documentCount={4}
      />
    )

    progress = screen.getByRole("progressbar", {
      name: "Analysis progress",
    })
    expect(progress).toHaveAttribute("aria-valuetext", "0 in flight, 3 finished")
    expect(progress).not.toHaveAttribute("aria-valuenow")

    rerender(
      <ProcessControls
        runState={runState({
          summary: runSummary({
            status: "completed",
            documentsCompleted: 4,
            documentsFailed: 0,
          }),
        })}
        documentCount={4}
      />
    )

    expect(
      screen.getByRole("status", { name: "Analysis status" })
    ).toHaveTextContent("Last run completed in 12.5 s — 4 completed, 0 failed.")
    expect(
      screen.queryByRole("progressbar", { name: "Analysis progress" })
    ).not.toBeInTheDocument()
  })

  it("keeps the live region mounted across state changes", () => {
    const { rerender } = render(
      <ProcessControls runState={runState()} documentCount={0} />
    )
    const status = screen.getByRole("status", { name: "Analysis status" })

    rerender(
      <ProcessControls
        runState={runState({ mode: "sequential" })}
        documentCount={2}
      />
    )

    expect(screen.getByRole("status", { name: "Analysis status" })).toBe(status)
    expect(status).toHaveTextContent("2 documents ready to run.")
  })

  it("summarizes the last run with clear metrics", () => {
    render(
      <ProcessControls
        runState={runState({ summary: runSummary() })}
        documentCount={4}
      />
    )

    expect(
      screen.getByRole("heading", { name: "Last run summary" })
    ).toBeVisible()
    expect(
      screen.getByRole("status", { name: "Analysis status" })
    ).toHaveTextContent("Last run partial in 12.5 s — 3 completed, 1 failed.")

    const summary = screen.getByRole("region", {
      name: "Last run summary",
    })
    expect(within(summary).getByText("Completed")).toBeVisible()
    expect(within(summary).getByText("3")).toBeVisible()
    expect(within(summary).getByText("Failed")).toBeVisible()
    expect(within(summary).getByText("1")).toBeVisible()
    expect(within(summary).getByText("Candidates")).toBeVisible()
    expect(within(summary).getByText("12")).toBeVisible()
    expect(within(summary).getByText("Conflicts")).toBeVisible()
    expect(within(summary).getByText("4")).toBeVisible()
  })

  it("presents start errors accessibly and protects long messages", () => {
    const longError =
      "analysis-start-error-with-a-deliberately-long-unbroken-token-that-must-wrap-safely"

    render(
      <ProcessControls
        runState={runState({ errorMessage: longError })}
        documentCount={2}
      />
    )

    const alert = screen.getByRole("alert")
    expect(within(alert).getByText("Analysis could not start")).toBeVisible()
    const message = within(alert).getByText(longError)
    expect(message).toHaveClass("break-words")
  })
})
