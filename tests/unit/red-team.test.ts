import { describe, expect, it } from "vitest"

import { buildRedTeamContext } from "@/lib/red-team/context"
import { validateRedTeamArgument } from "@/lib/red-team/validation"
import type {
  ChecklistItemRow,
  QaFindingRow,
} from "@/lib/supabase/database.types"

function item(
  id: string,
  title: string,
  status: ChecklistItemRow["status"]
): ChecklistItemRow {
  return {
    id,
    case_id: "case-1",
    title,
    description: "Description",
    category: "identity",
    required: true,
    status,
    sort_order: 0,
    single_package: false,
    consultant_note: null,
    approved_at: null,
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:00:00.000Z",
  }
}

function finding(
  id: string,
  title: string,
  status: QaFindingRow["status"]
): QaFindingRow {
  return {
    id,
    case_id: "case-1",
    checklist_item_id: null,
    document_id: null,
    rule_id: "rule",
    rule_version: "qa_rules_v1",
    severity: "warning",
    status,
    fingerprint: id,
    title,
    description: "Finding description",
    evidence: {},
    consultant_note: null,
    resolved_by: null,
    resolved_at: null,
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:00:00.000Z",
  }
}

describe("buildRedTeamContext", () => {
  it("splits sources into grounded Advocate and Challenger citation sets", () => {
    const context = buildRedTeamContext({
      checklistItems: [
        item("item-approved", "Passport bio page", "approved"),
        item("item-received", "Language test result", "received"),
        item("item-missing", "Proof of funds", "missing"),
        item("item-review", "Letter of acceptance", "needs_review"),
      ],
      qaFindings: [
        finding("qa-open", "Expiry issue", "open"),
        finding("qa-resolved", "Name mismatch", "resolved"),
        finding("qa-dismissed", "Stale statement", "dismissed"),
      ],
    })

    expect(context.sources).toHaveLength(7)
    expect(context.advocateSourceIds).toEqual([
      "checklist:item-approved",
      "checklist:item-received",
      "qa:qa-resolved",
      "qa:qa-dismissed",
    ])
    expect(context.challengerSourceIds).toEqual([
      "checklist:item-missing",
      "checklist:item-review",
      "qa:qa-open",
    ])
    expect(context.sources[0]).toMatchObject({
      id: "checklist:item-approved",
      kind: "checklist_item",
      label: "Checklist — Passport bio page",
      excerpt: expect.stringContaining("Status: approved"),
    })
    expect(context.sources[4]).toMatchObject({
      id: "qa:qa-open",
      kind: "qa_finding",
      label: "QA — Expiry issue",
    })
  })
})

describe("validateRedTeamArgument", () => {
  const allowed = ["checklist:item-1", "qa:qa-1"]

  it("accepts a cited summary from the allowed set", () => {
    expect(
      validateRedTeamArgument(
        {
          summary: "The checklist records one approved item.",
          citation_ids: ["checklist:item-1"],
        },
        allowed
      )
    ).toEqual({
      valid: true,
      argument: {
        summary: "The checklist records one approved item.",
        citationIds: ["checklist:item-1"],
      },
    })
  })

  it("rejects unknown, duplicate, or missing citations and long summaries", () => {
    expect(
      validateRedTeamArgument(
        { summary: "Claim.", citation_ids: ["fact:invented"] },
        allowed
      )
    ).toEqual({ valid: false, reason: "unknown_citation" })
    expect(
      validateRedTeamArgument(
        {
          summary: "Claim.",
          citation_ids: ["checklist:item-1", "checklist:item-1"],
        },
        allowed
      )
    ).toEqual({ valid: false, reason: "duplicate_citation" })
    expect(
      validateRedTeamArgument({ summary: "Claim.", citation_ids: [] }, allowed)
    ).toEqual({ valid: false, reason: "citations_required" })
    expect(
      validateRedTeamArgument(
        { summary: "x".repeat(601), citation_ids: ["checklist:item-1"] },
        allowed
      )
    ).toEqual({ valid: false, reason: "summary_length" })
  })

  it("allows a deterministic no-source side to omit citations", () => {
    expect(
      validateRedTeamArgument(
        { summary: "No matching sources are available.", citation_ids: [] },
        []
      )
    ).toMatchObject({ valid: true })
  })
})
