import { describe, expect, it } from "vitest"

import { buildQaReport, renderQaReportMarkdown } from "@/lib/qa/report"
import type { QaFindingRow } from "@/lib/supabase/database.types"

const FINDING: QaFindingRow = {
  id: "finding-1",
  case_id: "case-1",
  checklist_item_id: "item-1",
  document_id: "doc-1",
  rule_id: "document_expired",
  rule_version: "qa_rules_v1",
  severity: "critical",
  status: "open",
  fingerprint: "document_expired:fact-1",
  title: "Document expiry date is in the past: passport.pdf",
  description: "The extracted expiry date is before the review date.",
  evidence: {
    factIds: ["fact-1"],
    sourcePages: [1],
    rawValue: "2020-01-01",
  },
  consultant_note: null,
  resolved_by: null,
  resolved_at: null,
  created_at: "2026-12-20T10:00:00.000Z",
  updated_at: "2026-12-20T10:00:00.000Z",
}

describe("QA report", () => {
  it("summarizes findings by severity and status with source traceability", () => {
    const report = buildQaReport({
      caseTitle: "Asha — study permit",
      generatedAt: "2026-12-20T10:05:00.000Z",
      findings: [FINDING],
      documents: [
        {
          id: "doc-1",
          filename: "passport.pdf",
        },
      ],
      checklistItems: [{ id: "item-1", title: "Passport bio page" }],
    })

    expect(report.summary).toEqual({
      total: 1,
      open: 1,
      resolved: 0,
      dismissed: 0,
      critical: 1,
      warning: 0,
      info: 0,
    })
    expect(report.findings[0]).toMatchObject({
      ruleId: "document_expired",
      sourceDocumentId: "doc-1",
      sourceFilename: "passport.pdf",
      checklistItemTitle: "Passport bio page",
    })
  })

  it("renders a Markdown consultant QA report with explicit non-legal framing", () => {
    const report = buildQaReport({
      caseTitle: "Asha — study permit",
      generatedAt: "2026-12-20T10:05:00.000Z",
      findings: [FINDING],
      documents: [{ id: "doc-1", filename: "passport.pdf" }],
      checklistItems: [{ id: "item-1", title: "Passport bio page" }],
    })
    const markdown = renderQaReportMarkdown(report)

    expect(markdown).toContain("# Packet QA report")
    expect(markdown).toContain("not legal advice")
    expect(markdown).toContain("Document expiry date is in the past")
    expect(markdown).toContain("passport.pdf")
    expect(markdown).toContain("2020-01-01")
    expect(markdown).toContain("consultant review aid")
  })
})
