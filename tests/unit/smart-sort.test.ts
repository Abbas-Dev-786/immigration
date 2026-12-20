import { describe, expect, it } from "vitest"

import { validateSmartSortResult } from "@/lib/smart-sort/validation"

const ITEMS = [
  { id: "item-passport", title: "Passport bio page" },
  { id: "item-bank", title: "Proof of funds and bank statements" },
]

describe("validateSmartSortResult", () => {
  it("accepts a known checklist item and resolves its title", () => {
    expect(
      validateSmartSortResult(
        {
          checklist_item_id: "item-passport",
          confidence: 0.94,
          document_type: "passport",
          reason: "Contains passport number and identity page fields.",
        },
        ITEMS
      )
    ).toEqual({
      valid: true,
      suggestion: {
        checklistItemId: "item-passport",
        title: "Passport bio page",
        confidence: 0.94,
        documentType: "passport",
        reason: "Contains passport number and identity page fields.",
      },
    })
  })

  it("rejects unknown checklist ids, out-of-range confidence, and malformed output", () => {
    expect(
      validateSmartSortResult(
        {
          checklist_item_id: "invented",
          confidence: 0.9,
          document_type: "passport",
          reason: "Looks like a passport.",
        },
        ITEMS
      )
    ).toEqual({ valid: false, reason: "unknown_checklist_item" })

    expect(
      validateSmartSortResult(
        {
          checklist_item_id: "item-passport",
          confidence: 1.4,
          document_type: "passport",
          reason: "Looks like a passport.",
        },
        ITEMS
      )
    ).toEqual({ valid: false, reason: "confidence_range" })

    expect(validateSmartSortResult({ nope: true }, ITEMS)).toEqual({
      valid: false,
      reason: "schema_invalid",
    })
  })

  it("allows an explicit no-confident-match result", () => {
    expect(
      validateSmartSortResult(
        {
          checklist_item_id: "",
          confidence: 0.2,
          document_type: "other",
          reason: "The file does not clearly match any checklist item.",
        },
        ITEMS
      )
    ).toEqual({
      valid: true,
      suggestion: {
        checklistItemId: null,
        title: null,
        confidence: 0.2,
        documentType: "other",
        reason: "The file does not clearly match any checklist item.",
      },
    })
  })
})
