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

    expect(screen.getByRole("group", { name: "Verdict" })).toBeVisible()
    expect(
      screen.getByRole("heading", { level: 3, name: "Verdict" })
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Verdict" })).toBeVisible()
    expect(screen.queryByText("Verdict content")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Verdict" }))

    expect(screen.getByRole("region", { name: "Verdict" })).toBeVisible()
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
})
