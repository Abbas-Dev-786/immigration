// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { EvidenceCanvas } from "@/components/workspace/evidence-canvas"

afterEach(() => {
  cleanup()
})

describe("EvidenceCanvas", () => {
  it("renders graph, candidates, and audit tabs", () => {
    render(
      <EvidenceCanvas
        graph={<div>Graph content</div>}
        candidates={<div>Candidates content</div>}
        audit={<div>Audit content</div>}
      />
    )

    expect(screen.getByRole("tab", { name: "Graph" })).toBeVisible()
    expect(screen.getByRole("tab", { name: "Candidates" })).toBeVisible()
    expect(screen.getByRole("tab", { name: "Audit" })).toBeVisible()
  })

  it("shows the graph as the default canvas view", () => {
    render(
      <EvidenceCanvas
        graph={<div>Graph content</div>}
        candidates={<div>Candidates content</div>}
        audit={<div>Audit content</div>}
      />
    )

    expect(screen.getByText("Graph content")).toBeVisible()
  })

  it("switches between the candidates and audit views", () => {
    render(
      <EvidenceCanvas
        graph={<div>Graph content</div>}
        candidates={<div>Candidates content</div>}
        audit={<div>Audit content</div>}
      />
    )

    fireEvent.click(screen.getByRole("tab", { name: "Candidates" }))
    expect(screen.getByText("Candidates content")).toBeVisible()

    fireEvent.click(screen.getByRole("tab", { name: "Audit" }))
    expect(screen.getByText("Audit content")).toBeVisible()
  })
})
