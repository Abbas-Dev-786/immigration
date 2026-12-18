// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { AppShell } from "@/components/app-shell"

afterEach(() => {
  cleanup()
})

describe("AppShell accessibility", () => {
  it("provides a skip link and main landmark", () => {
    render(
      <AppShell user={{ id: "u1", email: "reviewer@example.test" }}>
        <p>Workspace</p>
      </AppShell>
    )

    expect(
      screen.getByRole("link", { name: "Skip to main content" })
    ).toHaveAttribute("href", "#main-content")
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content")
  })
})
