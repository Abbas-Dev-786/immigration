// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import {
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
} from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { ExportCenter } from "@/components/workspace/export-center"

afterEach(() => {
  cleanup()
})

describe("ExportCenter", () => {
  it("groups all exports behind one native menu trigger", () => {
    render(<ExportCenter caseId="case-1" />)

    const trigger = screen.getByRole("button", { name: "Export" })
    expect(trigger).toBeVisible()
    expect(trigger.tagName).toBe("BUTTON")
  })

  it("exposes every export as a native download link", () => {
    render(<ExportCenter caseId="case-1" />)
    fireEvent.click(screen.getByRole("button", { name: "Export" }))

    const expectedExports = [
      {
        name: "Review packet ZIP",
        href: "/api/cases/case-1/review-packet",
      },
      {
        name: "Proof pack Markdown",
        href: "/api/cases/case-1/proof-pack?format=md",
      },
      {
        name: "Proof pack JSON",
        href: "/api/cases/case-1/proof-pack?format=json",
      },
      {
        name: "Case record Markdown",
        href: "/api/cases/case-1/export?format=md",
      },
      {
        name: "Case record JSON",
        href: "/api/cases/case-1/export?format=json",
      },
    ]

    for (const expected of expectedExports) {
      const link = screen.getByRole("menuitem", { name: expected.name })
      expect(link.tagName).toBe("A")
      expect(link).toHaveAttribute("href", expected.href)
      expect(link).toHaveAttribute("download")
    }

    expect(
      screen.getByRole("group", { name: "Review packet" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("group", { name: "Proof pack" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("group", { name: "Case record" })
    ).toBeInTheDocument()
    expect(
      screen.getByText("Audit artifact — not a legal filing")
    ).toBeInTheDocument()
  })

  it("does not intercept native browser download handling", () => {
    render(<ExportCenter caseId="case-1" />)
    fireEvent.click(screen.getByRole("button", { name: "Export" }))

    const link = screen.getByRole("menuitem", { name: "Proof pack Markdown" })
    const clickEvent = createEvent.click(link)
    let wasDefaultPreventedByTheComponent = false

    link.addEventListener(
      "click",
      (event) => {
        wasDefaultPreventedByTheComponent = event.defaultPrevented
        event.preventDefault()
      },
      { once: true }
    )

    fireEvent(link, clickEvent)
    expect(wasDefaultPreventedByTheComponent).toBe(false)
  })
})
