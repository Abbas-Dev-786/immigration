// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { EvidenceCanvas } from "@/components/workspace/evidence-canvas"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function stubViewport(mobile: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: mobile,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
  )
}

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

  it("shows the graph as the default canvas view on desktop", () => {
    stubViewport(false)
    render(
      <EvidenceCanvas
        graph={<div>Graph content</div>}
        candidates={<div>Candidates content</div>}
        audit={<div>Audit content</div>}
      />
    )

    expect(screen.getByText("Graph content")).toBeVisible()
  })

  it("opens Candidates below md while keeping Graph one tap away", () => {
    stubViewport(true)
    render(
      <EvidenceCanvas
        graph={<div>Graph content</div>}
        candidates={<div>Candidates content</div>}
        audit={<div>Audit content</div>}
      />
    )

    expect(screen.getByText("Candidates content")).toBeVisible()
    expect(screen.queryByText("Graph content")).not.toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Graph" })).toBeVisible()

    fireEvent.click(screen.getByRole("tab", { name: "Graph" }))
    expect(screen.getByText("Graph content")).toBeVisible()
  })

  it("switches between the candidates and audit views", () => {
    stubViewport(false)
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
