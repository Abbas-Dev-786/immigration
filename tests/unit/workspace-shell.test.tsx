// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"

afterEach(() => {
  cleanup()
})

describe("WorkspaceShell", () => {
  it("renders a two-pane workspace with landmarks", () => {
    render(
      <WorkspaceShell inspector={<div>Inspector</div>}>
        <div>Evidence canvas</div>
      </WorkspaceShell>
    )

    expect(screen.getByRole("region", { name: "Evidence canvas" })).toBeVisible()
    expect(screen.getByRole("region", { name: "Candidate inspector" })).toBeVisible()
    expect(screen.getByText("Inspector")).toBeVisible()
  })

  it("renders the evidence tray slot without adding a third pane", () => {
    render(
      <WorkspaceShell
        inspector={<div>Inspector</div>}
        evidenceTray={<div>Evidence tray</div>}
      >
        <div>Evidence canvas</div>
      </WorkspaceShell>
    )

    const canvas = screen.getByRole("region", { name: "Evidence canvas" })
    expect(canvas).toContainElement(screen.getByText("Evidence tray"))
    expect(screen.getAllByRole("region")).toHaveLength(2)
  })
})
