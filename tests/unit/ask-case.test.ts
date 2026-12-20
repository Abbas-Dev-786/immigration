import { describe, expect, it } from "vitest"

import { buildCaseSources } from "@/lib/ask/context"
import { parseCaseCitations, validateAskAnswer } from "@/lib/ask/validation"
import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"
import type {
  AttributeFactRow,
  ChecklistItemRow,
  DocumentRow,
  IntakeAnswerRow,
  QaFindingRow,
} from "@/lib/supabase/database.types"
import type { MentionWithFacts } from "@/lib/types"

const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!

const answer: IntakeAnswerRow = {
  id: "answer-1",
  intake_session_id: "session-1",
  question_key: "full_name",
  answer_text: "Asha Verma",
  answered_at: "2026-12-20T09:00:00.000Z",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
}

const document: DocumentRow = {
  id: "doc-1",
  case_id: "case-1",
  filename: "passport.pdf",
  mime_type: "application/pdf",
  storage_path: "owner/case/doc-1.pdf",
  file_sha256: "a".repeat(64),
  page_count: 2,
  status: "completed",
  error_code: null,
  error_message: null,
  extraction_run_id: "run-1",
  checklist_item_id: "item-1",
  upload_source: "client",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:01:00.000Z",
}

const fact: AttributeFactRow = {
  id: "fact-1",
  person_mention_id: "mention-1",
  attribute_type: "name",
  raw_value: "MARYAM RAHIMI",
  normalized_value: null,
  normalization_method: null,
  calendar_system: null,
  identifier_type: null,
  relationship_role: null,
  relationship_person: null,
  source_page: 1,
  source_quote: "Surname: RAHIMI, Given names: MARYAM",
  source_locator_status: "verified",
  ambiguity_status: "none",
  extraction_model_id: "model",
  created_at: "2026-12-20T09:01:00.000Z",
}

const mention: MentionWithFacts = {
  id: "mention-1",
  documentId: "doc-1",
  documentFilename: "passport.pdf",
  mentionKey: "p1",
  roleInDocument: "passport holder",
  displayName: "MARYAM RAHIMI",
  extractionStatus: "complete",
  facts: [fact],
}

const checklistItem: ChecklistItemRow = {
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

const finding: QaFindingRow = {
  id: "qa-1",
  case_id: "case-1",
  checklist_item_id: "item-1",
  document_id: "doc-1",
  rule_id: "name_mismatch",
  rule_version: "qa_rules_v1",
  severity: "warning",
  status: "open",
  fingerprint: "name_mismatch:fact-1",
  title: "Name differs between intake and passport",
  description: "The client answer and extracted name differ.",
  evidence: { rawValues: ["Asha Verma", "MARYAM RAHIMI"] },
  consultant_note: null,
  resolved_by: null,
  resolved_at: null,
  created_at: "2026-12-20T09:02:00.000Z",
  updated_at: "2026-12-20T09:02:00.000Z",
}

describe("buildCaseSources", () => {
  it("builds a complete citation surface from all case evidence types", () => {
    const sources = buildCaseSources({
      playbook,
      answers: [answer],
      documents: [document],
      mentions: [mention],
      checklistItems: [checklistItem],
      qaFindings: [finding],
    })

    expect(sources.map((source) => source.id)).toEqual([
      "intake:full_name",
      "document:doc-1",
      "fact:fact-1",
      "checklist:item-1",
      "qa:qa-1",
    ])
    expect(sources[0]).toMatchObject({
      kind: "intake_answer",
      label: expect.stringContaining("What is your full legal name?"),
      excerpt: "Asha Verma",
    })
    expect(sources[2]?.excerpt).toContain("Surname: RAHIMI")
    expect(sources[3]?.excerpt).toContain("Needs review")
    expect(sources[4]?.excerpt).toContain("Severity: warning")
  })
})

describe("validateAskAnswer", () => {
  const sources = buildCaseSources({
    playbook,
    answers: [answer],
    documents: [document],
    mentions: [mention],
    checklistItems: [checklistItem],
    qaFindings: [finding],
  })

  it("accepts an answered response with valid citations and maps snapshots", () => {
    const result = validateAskAnswer(
      {
        status: "answered",
        answer: "The client stated Asha Verma while the passport says MARYAM RAHIMI.",
        citation_ids: ["intake:full_name", "fact:fact-1"],
      },
      sources
    )
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.status).toBe("answered")
    expect(result.citations.map((citation) => citation.id)).toEqual([
      "intake:full_name",
      "fact:fact-1",
    ])
  })

  it("rejects unsupported, duplicate, or missing citations", () => {
    expect(
      validateAskAnswer(
        {
          status: "answered",
          answer: "The passport is valid.",
          citation_ids: ["fact:invented"],
        },
        sources
      )
    ).toEqual({ valid: false, reason: "unknown_citation" })

    expect(
      validateAskAnswer(
        {
          status: "answered",
          answer: "The name differs.",
          citation_ids: ["fact:fact-1", "fact:fact-1"],
        },
        sources
      )
    ).toEqual({ valid: false, reason: "duplicate_citation" })

    expect(
      validateAskAnswer(
        { status: "answered", answer: "The name differs.", citation_ids: [] },
        sources
      )
    ).toEqual({ valid: false, reason: "citations_required" })
  })

  it("allows insufficient evidence without inventing a citation", () => {
    const result = validateAskAnswer(
      {
        status: "insufficient_evidence",
        answer: "No employment history is present in the supplied case sources.",
        citation_ids: [],
      },
      sources
    )
    expect(result).toMatchObject({ valid: true, status: "insufficient_evidence", citations: [] })
  })

  it("parses only valid stored citation snapshots", () => {
    expect(
      parseCaseCitations([
        sources[0],
        { id: "", kind: "unknown", label: 1, excerpt: null },
      ])
    ).toEqual([sources[0]])
  })
})
