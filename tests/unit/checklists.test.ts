import { describe, expect, it } from "vitest"

import {
  CHECKLIST_TEMPLATES,
  DEFAULT_CHECKLIST_TEMPLATE_KEY,
  getChecklistTemplate,
} from "@/lib/checklists/templates"
import { summarizeChecklist } from "@/lib/checklists/progress"
import type {
  ChecklistItemRow,
  ChecklistStatus,
} from "@/lib/supabase/database.types"

function item(
  id: string,
  status: ChecklistStatus,
  required = true
): ChecklistItemRow {
  return {
    id,
    case_id: "case-1",
    title: `Item ${id}`,
    description: null,
    category: "other",
    required,
    status,
    sort_order: 0,
    single_package: false,
    consultant_note: null,
    approved_at: status === "approved" ? "2026-12-20T10:00:00.000Z" : null,
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:00:00.000Z",
  }
}

describe("summarizeChecklist", () => {
  it("counts checklist states and reports approved completion separately", () => {
    const summary = summarizeChecklist([
      item("1", "missing"),
      item("2", "received"),
      item("3", "needs_review"),
      item("4", "approved"),
      item("5", "approved", false),
    ])

    expect(summary).toEqual({
      total: 5,
      requiredTotal: 4,
      requiredApproved: 1,
      approvedCount: 2,
      receivedCount: 3,
      needsReviewCount: 1,
      missingCount: 1,
      completionPercent: 40,
      requiredComplete: false,
    })
  })

  it("returns an empty summary when there are no checklist items", () => {
    expect(summarizeChecklist([])).toEqual({
      total: 0,
      requiredTotal: 0,
      requiredApproved: 0,
      approvedCount: 0,
      receivedCount: 0,
      needsReviewCount: 0,
      missingCount: 0,
      completionPercent: 0,
      requiredComplete: false,
    })
  })
})

describe("starter checklist templates", () => {
  it("ships a default starter template with required and optional items", () => {
    const template = getChecklistTemplate(DEFAULT_CHECKLIST_TEMPLATE_KEY)

    expect(template).not.toBeNull()
    expect(template?.items.length).toBeGreaterThanOrEqual(5)
    expect(template?.items.some((entry) => entry.required)).toBe(true)
    expect(template?.items.some((entry) => !entry.required)).toBe(true)
    expect(new Set(template?.items.map((entry) => entry.title)).size).toBe(
      template?.items.length
    )
  })

  it("labels templates as consultant-verifiable starters rather than legal requirements", () => {
    expect(CHECKLIST_TEMPLATES.length).toBeGreaterThan(0)
    for (const template of CHECKLIST_TEMPLATES) {
      const copy = `${template.name} ${template.description}`.toLowerCase()
      expect(copy).toContain("starter")
      expect(copy).toContain("verify")
    }
  })

  it("returns null for an unknown template key", () => {
    expect(getChecklistTemplate("not-a-template")).toBeNull()
  })
})
