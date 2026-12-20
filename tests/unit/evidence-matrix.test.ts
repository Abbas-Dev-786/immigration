import { describe, expect, it } from "vitest"

import { buildEvidenceMatrix } from "@/lib/evidence/matrix"
import type { AttributeType } from "@/lib/supabase/database.types"
import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"

const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!

function fact(
  id: string,
  documentId: string,
  attributeType: AttributeType,
  rawValue: string,
  extra: Record<string, unknown> = {}
) {
  return {
    id,
    documentId,
    attributeType,
    rawValue,
    calendarSystem: null,
    identifierType: null,
    relationshipRole: null,
    relationshipPerson: null,
    sourcePage: 1,
    sourceQuote: rawValue,
    sourceLocatorStatus: "verified",
    ...extra,
  }
}

describe("buildEvidenceMatrix", () => {
  it("compares canonical intake answers with extracted document facts", () => {
    const matrix = buildEvidenceMatrix({
      playbook,
      answers: [
        { question_key: "full_name", answer_text: "Asha Verma" },
        { question_key: "date_of_birth", answer_text: "1990-03-21" },
        { question_key: "passport_number", answer_text: "X9999999" },
        { question_key: "passport_expiry", answer_text: "2030-05-01" },
      ],
      documents: [{ id: "doc-1", filename: "D1-passport-extract.pdf" }],
      facts: [
        fact("name-1", "doc-1", "name", "MARYAM RAHIMI"),
        fact("dob-1", "doc-1", "dob", "1990-03-21"),
        fact("passport-1", "doc-1", "document_id", "P1234567", {
          identifierType: "passport",
        }),
        fact("expiry-1", "doc-1", "document_expiry", "2024-05-09"),
      ],
    })

    expect(matrix.documents).toEqual([
      { id: "doc-1", filename: "D1-passport-extract.pdf" },
    ])
    expect(matrix.rows.map((row) => [row.key, row.status])).toEqual([
      ["full_name", "conflict"],
      ["date_of_birth", "agree"],
      ["passport_number", "conflict"],
      ["passport_expiry", "conflict"],
    ])
    const passport = matrix.rows.find((row) => row.key === "passport_number")
    expect(passport?.intake?.value).toBe("X9999999")
    expect(passport?.cells).toEqual([
      expect.objectContaining({
        documentId: "doc-1",
        factId: "passport-1",
        value: "P1234567",
        status: "conflict",
        sourcePage: 1,
        sourceQuote: "P1234567",
        method: "identifier_mismatch",
      }),
    ])
  })

  it("marks a row missing when no document evidence exists yet", () => {
    const matrix = buildEvidenceMatrix({
      playbook,
      answers: [
        { question_key: "full_name", answer_text: "Asha Verma" },
        { question_key: "date_of_birth", answer_text: "1990-03-21" },
        { question_key: "passport_number", answer_text: "X9999999" },
        { question_key: "passport_expiry", answer_text: "2030-05-01" },
      ],
      documents: [],
      facts: [],
    })

    expect(matrix.documents).toEqual([])
    expect(matrix.rows).toHaveLength(4)
    expect(matrix.rows.every((row) => row.status === "missing")).toBe(true)
    expect(matrix.rows.every((row) => row.cells.length === 0)).toBe(true)
  })

  it("marks matching values as agree and ignores non-passport document ids", () => {
    const matrix = buildEvidenceMatrix({
      playbook,
      answers: [
        { question_key: "full_name", answer_text: "Asha Verma" },
        { question_key: "date_of_birth", answer_text: "1990-03-21" },
        { question_key: "passport_number", answer_text: "X9999999" },
        { question_key: "passport_expiry", answer_text: "2030-05-01" },
      ],
      documents: [{ id: "doc-1", filename: "passport.pdf" }],
      facts: [
        fact("name-1", "doc-1", "name", "Asha Verma"),
        fact("dob-1", "doc-1", "dob", "21 MAR 1990"),
        fact("national-id", "doc-1", "document_id", "13-0441-0076", {
          identifierType: "national_id",
        }),
        fact("passport-1", "doc-1", "document_id", "X9999999", {
          identifierType: "passport",
        }),
        fact("expiry-1", "doc-1", "document_expiry", "2030-05-01"),
      ],
    })

    expect(matrix.rows.every((row) => row.status === "agree")).toBe(true)
    const passport = matrix.rows.find((row) => row.key === "passport_number")
    expect(passport?.cells.map((cell) => cell.factId)).toEqual(["passport-1"])
  })
})
