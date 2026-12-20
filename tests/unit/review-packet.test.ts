import { strFromU8, unzipSync } from "fflate"
import { describe, expect, it } from "vitest"

import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"
import {
  buildReviewPacket,
  type ReviewPacketDownloadedFile,
} from "@/lib/review-packet/build"
import { planReviewPacketEntries } from "@/lib/review-packet/plan"
import type {
  CaseRow,
  ChecklistItemRow,
  DocumentRow,
  DocumentVersionRow,
  IntakeAnswerRow,
  IntakeSessionRow,
  QaFindingRow,
  RedTeamReviewRow,
} from "@/lib/types"

const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!

const CASE: CaseRow = {
  id: "case-1",
  owner_id: "user-1",
  title: "Asha — study permit",
  description: null,
  status: "review",
  is_synthetic: true,
  client_id: "client-1",
  template_key: playbook.templateKey,
  playbook_key: playbook.key,
  playbook_version: playbook.version,
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
}

function document(id: string, filename: string, storagePath: string): DocumentRow {
  return {
    id,
    case_id: "case-1",
    filename,
    mime_type: "application/pdf",
    storage_path: storagePath,
    file_sha256: "a".repeat(64),
    page_count: 1,
    status: "completed",
    error_code: null,
    error_message: null,
    extraction_run_id: "run-1",
    checklist_item_id: "item-1",
    upload_source: "client",
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:01:00.000Z",
  }
}

const DOC_PREPARED = document("doc-1", "passport:bio?.pdf", "owner/case/doc-1.pdf")
const DOC_ORIGINAL = document("doc-2", "bank-statement.pdf", "owner/case/doc-2.pdf")

const VERSION: DocumentVersionRow = {
  id: "version-1",
  case_id: "case-1",
  source_document_id: "doc-1",
  checklist_item_id: "item-1",
  kind: "normalized",
  filename: "01-passport-bio.pdf",
  storage_path: "owner/case/prepared/normalized/01-passport-bio.pdf",
  mime_type: "application/pdf",
  size_bytes: 14,
  page_count: 1,
  sha256: "b".repeat(64),
  preparation_version: "prep_v1",
  metadata: {},
  created_by: "user-1",
  created_at: "2026-12-20T09:10:00.000Z",
}

const CHECKLIST_ITEM: ChecklistItemRow = {
  id: "item-1",
  case_id: "case-1",
  title: "Passport bio page",
  description: "Passport identity page",
  category: "identity",
  required: true,
  status: "needs_review",
  sort_order: 0,
  single_package: false,
  consultant_note: null,
  approved_at: null,
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
}

const FINDING: QaFindingRow = {
  id: "qa-1",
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
  evidence: { rawValue: "2020-01-01" },
  consultant_note: null,
  resolved_by: null,
  resolved_at: null,
  created_at: "2026-12-20T09:20:00.000Z",
  updated_at: "2026-12-20T09:20:00.000Z",
}

const SESSION: IntakeSessionRow = {
  id: "session-1",
  case_id: "case-1",
  playbook_key: playbook.key,
  playbook_version: playbook.version,
  token_hash: "c".repeat(64),
  status: "completed",
  expires_at: "2026-12-27T09:00:00.000Z",
  revoked_at: null,
  completed_at: "2026-12-20T09:30:00.000Z",
  summary: {
    overview: "Asha is applying to study data analytics.",
    keyFacts: [
      { label: "Applicant", value: "Asha Verma", questionKeys: ["full_name"] },
    ],
    followUpQuestions: [],
    citedQuestionKeys: ["full_name"],
  },
  summary_status: "valid",
  summary_cited_keys: ["full_name"],
  summary_reason: null,
  created_by: "user-1",
  last_used_at: null,
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:30:00.000Z",
}

const ANSWER: IntakeAnswerRow = {
  id: "answer-1",
  intake_session_id: "session-1",
  question_key: "full_name",
  answer_text: "Asha Verma",
  answered_at: "2026-12-20T09:20:00.000Z",
  created_at: "2026-12-20T09:20:00.000Z",
  updated_at: "2026-12-20T09:20:00.000Z",
}

const RED_TEAM: RedTeamReviewRow = {
  id: "red-team-1",
  case_id: "case-1",
  status: "valid",
  advocate_summary: "The checklist records one received identity item.",
  challenger_summary: "The passport expiry finding remains open.",
  advocate_citation_ids: ["checklist:item-1"],
  challenger_citation_ids: ["qa:qa-1"],
  reason: null,
  model_id: "accounts/fireworks/models/glm-5p3-flash",
  prompt_version: "red_team_v1",
  schema_version: "red_team_argument_schema_v1",
  duration_ms: 30,
  attempts: 1,
  usage: null,
  created_by: "user-1",
  generated_at: "2026-12-20T09:50:00.000Z",
}

describe("review packet planning", () => {
  it("uses prepared derivatives and falls back to originals for unprepared documents", () => {
    const plan = planReviewPacketEntries(
      [DOC_PREPARED, DOC_ORIGINAL],
      [VERSION]
    )

    expect(plan.map((entry) => entry.zipPath)).toEqual([
      "documents/prepared/normalized/01-passport-bio.pdf",
      "documents/originals/bank-statement.pdf",
    ])
    expect(plan[0]).toMatchObject({
      sourceKind: "prepared",
      versionId: "version-1",
    })
    expect(plan[1]).toMatchObject({
      sourceKind: "original",
      sourceDocumentId: "doc-2",
    })
  })

  it("sanitizes filenames and de-duplicates collisions", () => {
    const plan = planReviewPacketEntries(
      [
        document("doc-a", "../passport:bio?.pdf", "a"),
        document("doc-b", "passport:bio?.pdf", "b"),
      ],
      []
    )
    expect(plan.map((entry) => entry.zipPath)).toEqual([
      "documents/originals/passport_bio_.pdf",
      "documents/originals/passport_bio_ (2).pdf",
    ])
  })
})

describe("buildReviewPacket", () => {
  it("creates a traceable ZIP with documents, reports, manifest, and warnings", () => {
    const plan = planReviewPacketEntries([DOC_PREPARED, DOC_ORIGINAL], [VERSION])
    const downloadedFiles: ReviewPacketDownloadedFile[] = [
      { ...plan[0]!, buffer: new TextEncoder().encode("prepared-pdf") },
      { ...plan[1]!, buffer: new TextEncoder().encode("original-pdf") },
    ]
    const packet = buildReviewPacket({
      caseRow: CASE,
      generatedAt: "2026-12-20T10:00:00.000Z",
      documents: [DOC_PREPARED, DOC_ORIGINAL],
      versions: [VERSION],
      checklistItems: [CHECKLIST_ITEM],
      qaFindings: [FINDING],
      audit: [
        {
          id: "event-1",
          source: "case",
          eventType: "qa_completed",
          actorEmail: "consultant@example.test",
          payload: { findings: 1 },
          createdAt: "2026-12-20T09:25:00.000Z",
        },
      ],
      intake: { playbook, session: SESSION, answers: [ANSWER] },
      redTeam: RED_TEAM,
      downloadedFiles,
      warnings: [
        {
          path: "documents/originals/missing.pdf",
          filename: "missing.pdf",
          code: "STORAGE_ERROR",
        },
      ],
    })

    expect(packet.manifest.fileCount).toBe(2)
    expect(packet.manifest.files).toHaveLength(2)
    expect(packet.manifest.files[0]).toMatchObject({
      path: "documents/prepared/normalized/01-passport-bio.pdf",
      sourceKind: "prepared",
      sizeBytes: 12,
    })
    expect(packet.manifest.files[0]?.sha256).toHaveLength(64)
    expect(packet.manifest.warnings).toEqual([
      {
        path: "documents/originals/missing.pdf",
        filename: "missing.pdf",
        code: "STORAGE_ERROR",
      },
    ])

    const entries = unzipSync(packet.zip)
    const names = Object.keys(entries)
    expect(names).toEqual(
      expect.arrayContaining([
        "review-packet/README.md",
        "review-packet/manifest.json",
        "review-packet/reports/intake-brief.md",
        "review-packet/reports/qa-report.md",
        "review-packet/reports/preparation-manifest.md",
        "review-packet/reports/preparation-manifest.json",
        "review-packet/reports/audit-trail.md",
        "review-packet/reports/red-team.md",
        "review-packet/documents/prepared/normalized/01-passport-bio.pdf",
        "review-packet/documents/originals/bank-statement.pdf",
      ])
    )
    expect(names.some((name) => name.includes(".."))).toBe(false)

    const read = (name: string) => strFromU8(entries[name]!)
    expect(read("review-packet/README.md")).toContain("not legal advice")
    expect(read("review-packet/README.md")).toContain("missing.pdf")
    expect(read("review-packet/reports/intake-brief.md")).toContain(
      "Asha is applying to study data analytics."
    )
    expect(read("review-packet/reports/intake-brief.md")).toContain("Asha Verma")
    expect(read("review-packet/reports/qa-report.md")).toContain(
      "Document expiry date is in the past"
    )
    expect(read("review-packet/reports/audit-trail.md")).toContain("qa\\_completed")
    expect(read("review-packet/reports/red-team.md")).toContain(
      "The passport expiry finding remains open."
    )
    expect(read("review-packet/manifest.json")).toContain(
      '"fileCount": 2'
    )
    expect(
      new TextDecoder().decode(
        entries["review-packet/documents/originals/bank-statement.pdf"]
      )
    ).toBe("original-pdf")
  })
})
