import { describe, expect, it } from "vitest"

import { AppError, isAppError } from "@/lib/errors"
import { postValidateExtraction } from "@/lib/inference/schemas"

const DOCUMENT_ID = "11111111-1111-4111-8111-111111111111"
const CONTEXT = {
  documentId: DOCUMENT_ID,
  pageCount: 2,
  modelId: "test-model",
} as const

function makeRaw(
  overrides: { document_id?: string; people?: unknown } = {}
): unknown {
  return {
    document_id: overrides.document_id ?? DOCUMENT_ID,
    people: overrides.people ?? [
      {
        mention_key: "p1",
        role_in_document: "passport holder",
        display_name: "MARYAM RAHIMI",
        extraction_status: "complete",
        facts: [
          {
            attribute_type: "name",
            raw_value: "MARYAM RAHIMI",
            source_page: 1,
            source_quote: "Given names: MARYAM",
            source_locator_status: "verified",
          },
          {
            attribute_type: "document_id",
            raw_value: "P1234567",
            source_page: 1,
            source_quote: "Passport number: P1234567",
            source_locator_status: "verified",
          },
        ],
      },
    ],
  }
}

function captureAppError(run: () => unknown): AppError {
  try {
    run()
  } catch (error) {
    if (isAppError(error)) return error
    throw error
  }
  throw new Error("Expected an AppError to be thrown")
}

describe("postValidateExtraction", () => {
  it("accepts a valid extraction and defaults identifier_type to 'other'", () => {
    const result = postValidateExtraction(makeRaw(), CONTEXT)

    expect(result.documentId).toBe(DOCUMENT_ID)
    expect(result.mentions).toHaveLength(1)
    expect(result.mentions[0]?.facts).toHaveLength(2)
    expect(result.mentions[0]?.facts[0]?.evidenceGrade).toBe(true)
    expect(result.mentions[0]?.facts[1]?.identifierType).toBe("other")
  })

  it("rejects a response for a different document", () => {
    const error = captureAppError(() =>
      postValidateExtraction(
        makeRaw({ document_id: "another-document" }),
        CONTEXT
      )
    )
    expect(error.code).toBe("MODEL_DOCUMENT_ID_MISMATCH")
  })

  it("keeps structural violations as MODEL_SCHEMA_INVALID with issue details", () => {
    const error = captureAppError(() =>
      postValidateExtraction(makeRaw({ people: "not-an-array" }), CONTEXT)
    )

    expect(error.code).toBe("MODEL_SCHEMA_INVALID")
    expect(error.message).toContain("people")
    expect(Array.isArray(error.details?.issues)).toBe(true)
  })

  it("maps attribute-type synonyms and unknown labels instead of failing the document", () => {
    const raw = makeRaw({
      people: [
        {
          mention_key: "p1",
          extraction_status: "complete",
          facts: [
            {
              attribute_type: "date_of_birth",
              raw_value: "21 MAR 1990",
              source_page: 1,
              source_quote: "Date of birth: 21 MAR 1990",
              source_locator_status: "verified",
            },
            {
              attribute_type: "passport_number",
              raw_value: "P1234567",
              source_page: 1,
              source_quote: "Passport number: P1234567",
              source_locator_status: "verified",
              identifier_type: "passport_number",
            },
            {
              attribute_type: "eye_colour",
              raw_value: "brown",
              source_page: 1,
              source_quote: "Eyes: brown",
              source_locator_status: "verified",
            },
          ],
        },
      ],
    })

    const facts = postValidateExtraction(raw, CONTEXT).mentions[0]?.facts ?? []
    expect(facts.map((fact) => fact.attributeType)).toEqual([
      "dob",
      "document_id",
      "other",
    ])
    expect(facts[1]?.identifierType).toBe("passport")
  })

  it("tolerates null or missing optional fields", () => {
    const raw = makeRaw({
      people: [
        {
          mention_key: null,
          extraction_status: null,
          facts: null,
        },
        {
          extraction_status: "unclear",
          facts: [
            {
              attribute_type: "name",
              raw_value: "MARIAM RAHIMI",
              source_page: null,
              source_quote: null,
              source_locator_status: null,
              ambiguity_status: null,
              calendar_system: null,
            },
          ],
        },
      ],
    })

    const result = postValidateExtraction(raw, CONTEXT)
    // The primary-subject guard keeps the mention with the most evidence (the
    // second entry here); the empty first entry is dropped.
    expect(result.mentions).toHaveLength(1)
    expect(result.mentions[0]?.mentionKey).toBe("p2")
    expect(result.mentions[0]?.extractionStatus).toBe("partial")

    const fact = result.mentions[0]?.facts[0]
    expect(fact?.sourcePage).toBeNull()
    expect(fact?.sourceLocatorStatus).toBe("unavailable")
    expect(fact?.ambiguityStatus).toBe("none")
    expect(fact?.evidenceGrade).toBe(false)
  })

  it("coerces numeric raw values and numeric-string page numbers", () => {
    const raw = makeRaw({
      people: [
        {
          mention_key: "p1",
          extraction_status: "complete",
          facts: [
            {
              attribute_type: "dob",
              raw_value: 1990,
              source_page: "1",
              source_quote: "Date of birth: 1990",
              source_locator_status: "verified",
            },
          ],
        },
      ],
    })

    const fact = postValidateExtraction(raw, CONTEXT).mentions[0]?.facts[0]
    expect(fact?.rawValue).toBe("1990")
    expect(fact?.sourcePage).toBe(1)
    expect(fact?.evidenceGrade).toBe(true)
  })

  it("downgrades an out-of-range page to an unavailable, non-evidence-grade fact", () => {
    const raw = makeRaw({
      people: [
        {
          mention_key: "p1",
          extraction_status: "complete",
          facts: [
            {
              attribute_type: "dob",
              raw_value: "21 MAR 1990",
              source_page: 9,
              source_quote: "Date of birth: 21 MAR 1990",
              source_locator_status: "verified",
            },
          ],
        },
      ],
    })

    const fact = postValidateExtraction(raw, CONTEXT).mentions[0]?.facts[0]
    expect(fact?.sourcePage).toBeNull()
    expect(fact?.sourceLocatorStatus).toBe("unavailable")
    expect(fact?.evidenceGrade).toBe(false)
  })

  it("downgrades an empty quote to an unavailable, non-evidence-grade fact", () => {
    const raw = makeRaw({
      people: [
        {
          mention_key: "p1",
          extraction_status: "complete",
          facts: [
            {
              attribute_type: "place",
              raw_value: "KABUL",
              source_page: 1,
              source_quote: "   ",
              source_locator_status: "verified",
            },
          ],
        },
      ],
    })

    const fact = postValidateExtraction(raw, CONTEXT).mentions[0]?.facts[0]
    expect(fact?.sourceQuote).toBeNull()
    expect(fact?.sourceLocatorStatus).toBe("unavailable")
    expect(fact?.evidenceGrade).toBe(false)
  })

  it("drops blank raw values and de-duplicates mention keys", () => {
    const blankPerson = {
      mention_key: "p1",
      extraction_status: "complete",
      facts: [
        {
          attribute_type: "name",
          raw_value: "   ",
          source_page: 1,
          source_quote: "Name: x",
          source_locator_status: "verified",
        },
      ],
    }
    const namedPerson = {
      mention_key: "p1",
      extraction_status: "complete",
      facts: [
        {
          attribute_type: "name",
          raw_value: "Maryam Rahimi",
          source_page: 1,
          source_quote: "Name: Maryam Rahimi",
          source_locator_status: "verified",
        },
      ],
    }

    const result = postValidateExtraction(
      makeRaw({ people: [blankPerson, namedPerson] }),
      CONTEXT
    )

    // The duplicate key becomes p1_2; that entry has the evidence so it is kept.
    expect(result.mentions).toHaveLength(1)
    expect(result.mentions[0]?.mentionKey).toBe("p1_2")
    expect(result.mentions[0]?.facts).toHaveLength(1)
  })

  it("keeps only the primary subject when the model emits extra people", () => {
    const raw = makeRaw({
      people: [
        {
          mention_key: "witness",
          role_in_document: "witness",
          extraction_status: "complete",
          facts: [
            {
              attribute_type: "name",
              raw_value: "Zahra Noori",
              source_page: 1,
              source_quote: "Statement of: Zahra Noori (neighbour)",
              source_locator_status: "verified",
            },
          ],
        },
        {
          mention_key: "p1",
          role_in_document: "subject",
          extraction_status: "complete",
          facts: [
            {
              attribute_type: "name",
              raw_value: "Maryam Rahimi",
              source_page: 1,
              source_quote: "I have known Maryam Rahimi for many years.",
              source_locator_status: "verified",
            },
            {
              attribute_type: "dob",
              raw_value: "1990",
              source_page: 1,
              source_quote: "She told me she was born in Kabul in 1990.",
              source_locator_status: "verified",
            },
            {
              attribute_type: "place",
              raw_value: "Kabul",
              source_page: 1,
              source_quote: "She told me she was born in Kabul in 1990.",
              source_locator_status: "verified",
            },
          ],
        },
      ],
    })

    const result = postValidateExtraction(raw, CONTEXT)

    expect(result.mentions).toHaveLength(1)
    expect(result.mentions[0]?.mentionKey).toBe("p1")
    expect(result.mentions[0]?.facts).toHaveLength(3)
  })

  it("forces image-page locators to 'approximate' even if the model says 'verified'", () => {
    const raw = makeRaw({
      people: [
        {
          mention_key: "p1",
          extraction_status: "complete",
          facts: [
            {
              attribute_type: "name",
              raw_value: "MARIAM RAHIMI",
              source_page: 1,
              source_quote: "Surname: RAHIMI Given names: MARIAM",
              source_locator_status: "verified",
            },
          ],
        },
      ],
    })

    const fact = postValidateExtraction(raw, {
      ...CONTEXT,
      pageKinds: ["image"],
    }).mentions[0]?.facts[0]
    expect(fact?.sourceLocatorStatus).toBe("approximate")
    expect(fact?.evidenceGrade).toBe(true)
  })

  it("rejects more than the maximum number of mentions", () => {
    const people = Array.from({ length: 9 }, (_, index) => ({
      mention_key: `p${String(index + 1)}`,
      extraction_status: "complete",
      facts: [],
    }))

    const error = captureAppError(() =>
      postValidateExtraction(makeRaw({ people }), CONTEXT)
    )
    expect(error.code).toBe("MODEL_SCHEMA_INVALID")
  })

  it("accepts expiry, document-date, and signature facts for packet QA", () => {
    const raw = makeRaw({
      people: [
        {
          mention_key: "p1",
          extraction_status: "complete",
          facts: [
            {
              attribute_type: "passport_expiry",
              raw_value: "2030-05-01",
              source_page: 1,
              source_quote: "Date of expiry: 01 MAY 2030",
              source_locator_status: "verified",
            },
            {
              attribute_type: "statement_date",
              raw_value: "01 DEC 2026",
              source_page: 1,
              source_quote: "Statement date: 01 DEC 2026",
              source_locator_status: "verified",
            },
            {
              attribute_type: "signature_status",
              raw_value: "Signature missing",
              source_page: 1,
              source_quote: "Signature: [blank]",
              source_locator_status: "verified",
            },
          ],
        },
      ],
    })

    const facts = postValidateExtraction(raw, CONTEXT).mentions[0]?.facts ?? []
    expect(facts.map((fact) => fact.attributeType)).toEqual([
      "document_expiry",
      "document_date",
      "signature",
    ])
  })
})
