// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"

afterEach(() => {
  cleanup()
})

describe("WorkspaceShell responsive layout", () => {
  it("stacks panes on small screens", () => {
    render(
      <WorkspaceShell inspector={<div>Inspector</div>}>
        <div>Evidence canvas</div>
      </WorkspaceShell>
    )

    expect(
      screen.getByRole("region", { name: "Evidence canvas" })
    ).toBeVisible()
    expect(
      screen.getByRole("region", { name: "Candidate inspector" })
    ).toBeVisible()
  })

  it("defines the desktop, laptop, tablet, and mobile column contract", () => {
    render(
      <WorkspaceShell
        inspector={<div>Inspector</div>}
        evidenceTray={<div>Evidence tray</div>}
      >
        <div>Evidence canvas</div>
      </WorkspaceShell>
    )

    const shell = screen.getByRole("region", { name: "Evidence canvas" })
      .parentElement
    expect(shell).not.toBeNull()
    expect(shell?.className).toMatch(/(?:^|\s)grid-cols-1(?:\s|$)/)
    expect(shell?.className).toContain(
      "lg:grid-cols-[minmax(0,1fr)_minmax(20rem,22rem)]"
    )
    expect(shell?.className).toContain(
      "xl:grid-cols-[minmax(0,1fr)_400px]"
    )
  })

  it("keeps the panes and evidence tray inside the grid width", () => {
    render(
      <WorkspaceShell
        inspector={<div>Inspector</div>}
        evidenceTray={<div>Evidence tray</div>}
      >
        <div>Evidence canvas</div>
      </WorkspaceShell>
    )

    const canvas = screen.getByRole("region", { name: "Evidence canvas" })
    const inspector = screen.getByRole("region", {
      name: "Candidate inspector",
    })
    const tray = screen
      .getByText("Evidence tray")
      .closest('[data-slot="evidence-tray-slot"]')

    for (const pane of [canvas, inspector, tray]) {
      expect(pane?.className).toMatch(/(?:^|\s)min-w-0(?:\s|$)/)
      expect(pane?.className).toMatch(/(?:^|\s)max-w-full(?:\s|$)/)
    }
  })
})
