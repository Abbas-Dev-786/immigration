import { describe, expect, it } from "vitest"

import {
  checklistStatusAfterAction,
  checklistStatusAfterDelete,
  checklistStatusAfterUpload,
} from "@/lib/checklists/state"
import { isAppError } from "@/lib/errors"

describe("checklist status transitions", () => {
  it("returns an uploaded item to received, including after prior approval", () => {
    expect(checklistStatusAfterUpload()).toBe("received")
  })

  it("marks an item missing when its last document is deleted", () => {
    expect(checklistStatusAfterDelete("approved", 0)).toEqual({
      status: "missing",
      clearApproval: true,
    })
  })

  it("keeps an approved item approved when another document remains", () => {
    expect(checklistStatusAfterDelete("approved", 1)).toEqual({
      status: "approved",
      clearApproval: false,
    })
  })

  it("keeps a non-approved item received while documents remain", () => {
    expect(checklistStatusAfterDelete("received", 2)).toEqual({
      status: "received",
      clearApproval: false,
    })
  })

  it("approves an item only when it has at least one document", () => {
    expect(checklistStatusAfterAction("received", "approve", true)).toBe(
      "approved"
    )

    try {
      checklistStatusAfterAction("missing", "approve", false)
      throw new Error("Expected VALIDATION_ERROR")
    } catch (error) {
      expect(isAppError(error)).toBe(true)
      if (isAppError(error)) expect(error.code).toBe("VALIDATION_ERROR")
    }
  })

  it("reopening returns to received when documents exist and missing otherwise", () => {
    expect(checklistStatusAfterAction("approved", "reopen", true)).toBe(
      "received"
    )
    expect(checklistStatusAfterAction("approved", "reopen", false)).toBe(
      "missing"
    )
  })
})
