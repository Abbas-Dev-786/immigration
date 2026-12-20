// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { DocumentReusePanel } from "@/components/evidence/document-reuse-panel"
import type { DocumentReuseAlert } from "@/lib/document-reuse/detect"

const ALERT: DocumentReuseAlert = {
  sha256: "a".repeat(64),
  caseCount: 2,
  currentDocuments: [
    {
      documentId: "doc-1",
      caseId: "case-1",
      caseTitle: "Asha — study permit",
      filename: "passport.pdf",
      createdAt: "2026-12-20T09:00:00.000Z",
    },
  ],
  otherCaseDocuments: [
    {
      documentId: "doc-2",
      caseId: "case-2",
      caseTitle: "Rohan — visitor visa",
      filename: "passport-copy.pdf",
      createdAt: "2026-12-20T10:00:00.000Z",
    },
  ],
}

afterEach(() => cleanup())

describe("DocumentReusePanel", () => {
  it("shows a reassuring empty state when no reuse exists", () => {
    render(<DocumentReusePanel alerts={[]} />)
    expect(screen.getByText("Document reuse alerts")).toBeVisible()
    expect(
      screen.getByText(/No identical document fingerprints were found/i)
    ).toBeVisible()
    expect(screen.getByText(/not a fraud determination/i)).toBeVisible()
  })

  it("links to the other owned case and frames the alert as review-only", () => {
    render(<DocumentReusePanel alerts={[ALERT]} />)

    expect(
      screen.getByText("Same file fingerprint appears in 2 cases")
    ).toBeVisible()
    expect(screen.getByText("passport.pdf")).toBeVisible()
    expect(screen.getByText(/passport-copy.pdf/)).toBeVisible()
    const link = screen.getByRole("link", { name: /Rohan — visitor visa/ })
    expect(link).toHaveAttribute("href", "/cases/case-2")
    expect(
      screen.getByText(/Confirm whether this is intentional document reuse/i)
    ).toBeVisible()
  })
})
