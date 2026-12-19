// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { InspectorSection } from "@/components/workspace/inspector-section"

afterEach(() => {
  cleanup()
})

describe("InspectorSection", () => {
  it("renders an accessible collapsible section", () => {
    render(
      <InspectorSection id="verdict" title="Verdict">
        <p>Verdict content</p>
      </InspectorSection>
    )

    const section = screen.getByRole("region", { name: "Verdict" })
    expect(section).toBeVisible()
    expect(
      screen.getByRole("heading", { level: 3, name: "Verdict" })
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Verdict" })).toBeVisible()
    expect(screen.queryByText("Verdict content")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Verdict" }))

    expect(screen.getByRole("region", { name: "Verdict" })).toBe(section)
    expect(screen.getByRole("group", { name: "Verdict" })).toBeVisible()
    expect(screen.getByText("Verdict content")).toBeVisible()
  })

  it("shows its description and content when opened by default", () => {
    render(
      <InspectorSection
        id="decision"
        title="Human decision"
        description="The reviewer decides the outcome."
        defaultOpen
      >
        <p>Decision content</p>
      </InspectorSection>
    )

    expect(screen.getByText("The reviewer decides the outcome.")).toBeVisible()
    expect(screen.getByRole("region", { name: "Human decision" })).toBeVisible()
    expect(screen.getByText("Decision content")).toBeVisible()
  })

  it("wraps a long unbroken description safely", () => {
    const longDescription = "Deterministic-evidence".repeat(24)

    render(
      <InspectorSection
        id="evidence"
        title="Evidence comparison"
        description={longDescription}
        defaultOpen
      >
        <p>Evidence content</p>
      </InspectorSection>
    )

    const description = screen.getByText(longDescription)
    expect(description).toBeVisible()
    expect(description.className).toContain("break-words")
  })

  it("is keyboard reachable and opens through native button activation", () => {
    render(
      <InspectorSection id="verdict" title="Verdict">
        <p>Verdict content</p>
      </InspectorSection>
    )

    const trigger = screen.getByRole("button", { name: "Verdict" })
    expect(trigger).toHaveAttribute("type", "button")
    expect(trigger).toHaveAttribute("tabindex", "0")

    trigger.focus()
    expect(trigger).toHaveFocus()
    // jsdom does not synthesize a native button's Enter activation; verify the
    // native button contract and then exercise its focused activation path.
    fireEvent.keyDown(trigger, { key: "Enter" })
    fireEvent.click(trigger)

    expect(screen.getByText("Verdict content")).toBeVisible()
  })
})
