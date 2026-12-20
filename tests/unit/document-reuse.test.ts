import { describe, expect, it } from "vitest"

import { detectDocumentReuse } from "@/lib/document-reuse/detect"

const CASES = [
  { id: "case-1", title: "Asha — study permit" },
  { id: "case-2", title: "Rohan — visitor visa" },
  { id: "case-3", title: "Meera — UK student" },
]

const HASH_A = "a".repeat(64)
const HASH_B = "b".repeat(64)

describe("detectDocumentReuse", () => {
  it("flags identical fingerprints shared with another case and groups case counts", () => {
    const alerts = detectDocumentReuse({
      currentCaseId: "case-1",
      cases: CASES,
      documents: [
        {
          id: "doc-1",
          caseId: "case-1",
          filename: "passport.pdf",
          fileSha256: HASH_A,
          createdAt: "2026-12-20T09:00:00.000Z",
        },
        {
          id: "doc-2",
          caseId: "case-2",
          filename: "client-passport-copy.pdf",
          fileSha256: HASH_A,
          createdAt: "2026-12-20T10:00:00.000Z",
        },
        {
          id: "doc-3",
          caseId: "case-3",
          filename: "passport-scan.pdf",
          fileSha256: HASH_A,
          createdAt: "2026-12-20T11:00:00.000Z",
        },
        {
          id: "doc-4",
          caseId: "case-1",
          filename: "bank-statement.pdf",
          fileSha256: HASH_B,
          createdAt: "2026-12-20T09:30:00.000Z",
        },
      ],
    })

    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({
      sha256: HASH_A,
      caseCount: 3,
      currentDocuments: [
        expect.objectContaining({
          documentId: "doc-1",
          filename: "passport.pdf",
        }),
      ],
    })
    expect(alerts[0]?.otherCaseDocuments.map((document) => document.caseId)).toEqual([
      "case-3",
      "case-2",
    ])
    expect(alerts[0]?.otherCaseDocuments[0]?.caseTitle).toBe(
      "Meera — UK student"
    )
  })

  it("does not alert for documents that only exist in one case", () => {
    const alerts = detectDocumentReuse({
      currentCaseId: "case-1",
      cases: CASES,
      documents: [
        {
          id: "doc-1",
          caseId: "case-1",
          filename: "passport.pdf",
          fileSha256: HASH_A,
          createdAt: "2026-12-20T09:00:00.000Z",
        },
        {
          id: "doc-2",
          caseId: "case-1",
          filename: "passport-copy.pdf",
          fileSha256: HASH_A,
          createdAt: "2026-12-20T09:05:00.000Z",
        },
      ],
    })
    expect(alerts).toEqual([])
  })

  it("ignores documents from cases outside the supplied workspace scope", () => {
    const alerts = detectDocumentReuse({
      currentCaseId: "case-1",
      cases: CASES,
      documents: [
        {
          id: "doc-1",
          caseId: "case-1",
          filename: "passport.pdf",
          fileSha256: HASH_A,
          createdAt: "2026-12-20T09:00:00.000Z",
        },
        {
          id: "doc-foreign",
          caseId: "case-foreign",
          filename: "foreign.pdf",
          fileSha256: HASH_A,
          createdAt: "2026-12-20T10:00:00.000Z",
        },
      ],
    })
    expect(alerts).toEqual([])
  })
})
