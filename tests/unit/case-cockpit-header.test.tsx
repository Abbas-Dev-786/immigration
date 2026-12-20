// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { CaseCockpitHeader } from "@/components/workspace/case-cockpit-header"
import type { CaseRow, ProcessingRunRow } from "@/lib/types"

const caseRow: CaseRow = {
  id: "case-1",
  owner_id: "user-1",
  title: "Synthetic Demo Case",
  description: "A compact review cockpit",
  status: "review",
  is_synthetic: true,
  client_id: null,
  template_key: null,
  playbook_key: null,
  playbook_version: null,
  created_at: "2026-12-18T00:00:00.000Z",
  updated_at: "2026-12-18T00:10:00.000Z",
}

const latestRun: ProcessingRunRow = {
  id: "run-1",
  case_id: "case-1",
  model_id: "accounts/fireworks/models/glm-5p3-flash",
  prompt_version: "prompt-v1",
  schema_version: "schema-v1",
  normalization_version: "normalization-v1",
  ranking_version: "ranking-v1",
  concurrency_limit: 4,
  mode: "concurrent",
  status: "completed",
  started_at: "2026-12-18T00:04:00.000Z",
  completed_at: "2026-12-18T00:05:00.000Z",
  duration_ms: 60_000,
  metadata: {},
  created_at: "2026-12-18T00:04:00.000Z",
}

afterEach(() => {
  cleanup()
})

describe("CaseCockpitHeader", () => {
  it("shows case status, counts, and the last run", () => {
    render(
      <CaseCockpitHeader
        caseRow={caseRow}
        documentCount={8}
        candidateCount={28}
        conflictCount={10}
        latestRun={latestRun}
      />
    )

    expect(
      screen.getByRole("heading", { name: "Synthetic Demo Case" })
    ).toBeVisible()
    expect(screen.getByText("In review")).toBeVisible()
    expect(screen.getByText("8 documents")).toBeVisible()
    expect(screen.getByText("28 candidates")).toBeVisible()
    expect(screen.getByText("10 conflicts")).toBeVisible()
    expect(screen.getByText("Last run: completed")).toBeVisible()
  })

  it("gives the empty-run state a clear text status", () => {
    render(
      <CaseCockpitHeader
        caseRow={caseRow}
        documentCount={0}
        candidateCount={0}
        conflictCount={0}
        latestRun={null}
      />
    )

    expect(screen.getByText("No analysis run yet")).toBeVisible()
  })

  it("protects long case descriptions from overflow", () => {
    render(
      <CaseCockpitHeader
        caseRow={{
          ...caseRow,
          description:
            "Supercalifragilisticexpialidocious-case-description-without-natural-break-points",
        }}
        documentCount={8}
        candidateCount={28}
        conflictCount={10}
        latestRun={latestRun}
      />
    )

    const description = screen.getByText(
      "Supercalifragilisticexpialidocious-case-description-without-natural-break-points"
    )
    expect(description).toBeVisible()
    expect(description).toHaveClass("break-words")
  })

  it("provides a primary action slot", () => {
    render(
      <CaseCockpitHeader
        caseRow={caseRow}
        documentCount={8}
        candidateCount={28}
        conflictCount={10}
        latestRun={latestRun}
      >
        <button type="button">Run analysis</button>
      </CaseCockpitHeader>
    )

    expect(screen.getByRole("button", { name: "Run analysis" })).toBeVisible()
  })
})
