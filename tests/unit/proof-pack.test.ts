import { describe, expect, it } from "vitest"

import { buildProofPack, renderProofPackMarkdown } from "@/lib/proof-pack"
import type { ProofPackInput } from "@/lib/proof-pack"
import type {
  AttributeFactRow,
  AuditEventItem,
  CaseRow,
  CandidateWithEvidence,
  DocumentRow,
  ProcessingRunRow,
} from "@/lib/types"
import type { CrossExaminationRecord } from "@/lib/data/cross-examinations"

const caseRow: CaseRow = {
  id: "case-1",
  owner_id: "owner-1",
  title: "Synthetic immigration demo",
  description: "Synthetic records for the courtroom demo",
  status: "review",
  is_synthetic: true,
  client_id: null,
  template_key: null,
  playbook_key: null,
  playbook_version: null,
  created_at: "2026-12-17T09:00:00.000Z",
  updated_at: "2026-12-17T10:30:00.000Z",
}

const documents: DocumentRow[] = [
  {
    id: "document-1",
    case_id: "case-1",
    filename: "D1-passport-extract.pdf",
    mime_type: "application/pdf",
    storage_path: "cases/case-1/D1-passport-extract.pdf",
    file_sha256: "sha256:d1",
    page_count: 4,
    status: "completed",
    error_code: null,
    error_message: null,
    extraction_run_id: "run-1",
    checklist_item_id: null,
    upload_source: "consultant",
    created_at: "2026-12-17T09:01:00.000Z",
    updated_at: "2026-12-17T09:02:00.000Z",
  },
]

function fact(overrides: Partial<AttributeFactRow> = {}): AttributeFactRow {
  return {
    id: "fact-1",
    person_mention_id: "mention-1",
    attribute_type: "name",
    raw_value: "Maryam Rahimi",
    normalized_value: "maryam rahimi",
    normalization_method: "lowercase",
    calendar_system: null,
    identifier_type: null,
    relationship_role: null,
    relationship_person: null,
    source_page: 2,
    source_quote: "Maryam Rahimi",
    source_locator_status: "verified",
    ambiguity_status: "none",
    extraction_model_id: "accounts/fireworks/models/glm-5p3-flash",
    created_at: "2026-12-17T09:03:00.000Z",
    ...overrides,
  }
}

const facts = [
  fact(),
  fact({
    id: "fact-2",
    person_mention_id: "mention-2",
    attribute_type: "document_id",
    raw_value: "P123456",
    normalized_value: "p123456",
    source_page: 3,
    source_quote: "Passport No. P123456",
  }),
]

const candidate: CandidateWithEvidence = {
  id: "candidate-1",
  caseId: "case-1",
  rankingScore: 82,
  rankingBreakdown: { name: 40, dob: 30, document_id: 12 },
  reviewLabel: "mixed_evidence_needs_review",
  reviewStatus: "rejected_by_reviewer",
  conflictCount: 1,
  explanation: "The deterministic evidence contains one conflict.",
  explanationFactIds: ["fact-2"],
  explanationStatus: "valid",
  mentionA: {
    id: "mention-1",
    mentionKey: "D1:m1",
    displayName: "Maryam Rahimi",
    roleInDocument: "primary",
    documentId: "document-1",
    documentFilename: "D1-passport-extract.pdf",
    facts: [facts[0]],
  },
  mentionB: {
    id: "mention-2",
    mentionKey: "D7:m1",
    displayName: "Maryam Rahimi",
    roleInDocument: "primary",
    documentId: "document-1",
    documentFilename: "D7-visa-extract.pdf",
    facts: [facts[1]],
  },
  evidence: [
    {
      id: "evidence-1",
      attributeType: "name",
      factAId: "fact-1",
      factBId: "fact-2",
      comparisonStatus: "conflict",
      comparisonMethod: "exact_identifier",
      details: { difference: "name vs document identifier" },
    },
  ],
  reviewEvents: [
    {
      id: "review-1",
      action: "rejected",
      note: "Different document identifiers",
      actorEmail: "reviewer@example.test",
      previousStatus: "needs_review",
      newStatus: "rejected_by_reviewer",
      createdAt: "2026-12-17T10:15:00.000Z",
    },
  ],
}

const crossExaminations: CrossExaminationRecord[] = [
  {
    id: "cross-1",
    candidateId: "candidate-1",
    status: "valid",
    advocateSummary: "The extracted names agree.",
    prosecutorSummary: "The document identifiers differ.",
    advocateFactIds: ["fact-1"],
    prosecutorFactIds: ["fact-2"],
    reason: null,
    generatedAt: "2026-12-17T10:10:00.000Z",
    modelId: "accounts/fireworks/models/glm-5p3-flash",
    promptVersion: "cross_examination_v1",
    schemaVersion: "cross_examination_v1",
  },
]

const audit: AuditEventItem[] = [
  {
    id: "event-1",
    source: "review",
    eventType: "candidate_reviewed",
    actorEmail: "reviewer@example.test",
    payload: { action: "rejected" },
    createdAt: "2026-12-17T10:15:01.000Z",
  },
]

const runs: ProcessingRunRow[] = [
  {
    id: "run-1",
    case_id: "case-1",
    model_id: "accounts/fireworks/models/glm-5p3-flash",
    prompt_version: "extraction_v1",
    schema_version: "extraction_v1",
    normalization_version: "normalization_v1",
    ranking_version: "ranking_v1",
    concurrency_limit: 2,
    mode: "concurrent",
    status: "completed",
    started_at: "2026-12-17T09:01:01.000Z",
    completed_at: "2026-12-17T09:02:00.000Z",
    duration_ms: 59_000,
    metadata: { document_count: 1 },
    created_at: "2026-12-17T09:01:00.000Z",
  },
]

function input(overrides: Partial<ProofPackInput> = {}): ProofPackInput {
  return {
    caseRow,
    documents,
    mentions: [
      {
        mention: {
          mention_key: "D1:m1",
          role_in_document: "primary",
          display_name: "Maryam Rahimi",
        },
        facts: [
          {
            id: "fact-1",
            attribute_type: "name",
            raw_value: "Maryam Rahimi",
            normalized_value: "maryam rahimi",
            source_quote: "Maryam Rahimi",
            source_page: 2,
          },
          {
            id: "fact-2",
            attribute_type: "document_id",
            raw_value: "P123456",
            normalized_value: "p123456",
            source_quote: "Passport No. P123456",
            source_page: 3,
          },
        ],
      },
    ],
    candidates: [candidate],
    crossExaminations,
    audit,
    runs,
    exportedAt: "2026-12-17T11:00:00.000Z",
    ...overrides,
  }
}

describe("buildProofPack", () => {
  it("returns the complete machine-readable audit chain", () => {
    const pack = buildProofPack(input())

    expect(pack.case).toMatchObject({
      id: "case-1",
      title: "Synthetic immigration demo",
      status: "review",
      isSynthetic: true,
    })
    expect(pack.case).not.toHaveProperty("owner_id")
    expect(Object.keys(pack.case)).not.toContain("owner_id")
    expect(pack.documents).toEqual(documents)
    expect(pack.factLedger).toHaveLength(2)
    expect(pack.factLedger[0]).toMatchObject({
      id: "fact-1",
      mentionKey: "D1:m1",
      attributeType: "name",
      rawValue: "Maryam Rahimi",
      normalizedValue: "maryam rahimi",
      sourceQuote: "Maryam Rahimi",
      sourcePage: 2,
    })
    expect(pack.candidates).toHaveLength(1)
    expect(pack.candidates[0]).toMatchObject({
      id: "candidate-1",
      rankingScore: 82,
      reviewStatus: "rejected_by_reviewer",
      evidence: [
        {
          attributeType: "name",
          comparisonStatus: "conflict",
          comparisonMethod: "exact_identifier",
          factAId: "fact-1",
          factBId: "fact-2",
        },
      ],
      reviewEvents: candidate.reviewEvents,
      crossExaminations,
    })
    expect(pack.crossExaminations).toEqual(crossExaminations)
    expect(pack.audit).toEqual(audit)
    expect(pack.runs).toEqual(runs)
  })
})

describe("renderProofPackMarkdown", () => {
  it("includes the source-to-audit chain and filing boundary", () => {
    const markdown = renderProofPackMarkdown(input())

    expect(markdown).toContain("# IdentityGraph proof pack")
    expect(markdown).toContain("Audit artifact — not a legal filing")
    expect(markdown).toContain("Case metadata")
    expect(markdown).toContain("Synthetic immigration demo")
    expect(markdown).toContain("Source documents")
    expect(markdown).toContain("D1-passport-extract.pdf")
    expect(markdown).toContain("sha256:d1")
    expect(markdown).toContain("Fact ledger")
    expect(markdown).toContain("Maryam Rahimi")
    expect(markdown).toContain("maryam rahimi")
    expect(markdown).toContain("Passport No. P123456")
    expect(markdown).toContain("p. 3")
    expect(markdown).toContain("Candidate comparisons")
    expect(markdown).toContain("D1-passport-extract.pdf ↔ D7-visa-extract.pdf")
    expect(markdown).toContain("Conflict")
    expect(markdown).toContain("Adversarial review")
    expect(markdown).toContain("Advocate: The extracted names agree.")
    expect(markdown).toContain("Prosecutor: The document identifiers differ.")
    expect(markdown).toContain("Cited facts: fact-1")
    expect(markdown).toContain("Human review decisions")
    expect(markdown).toContain("Rejected by reviewer@example.test")
    expect(markdown).toContain("Audit trail")
    expect(markdown).toContain("candidate\\_reviewed")
    expect(markdown).toContain("Model and pipeline metadata")
    expect(markdown).toContain("accounts/fireworks/models/glm-5p3-flash")
    expect(markdown).toContain("normalization\\_v1")
    expect(markdown).toContain("ranking\\_v1")
    expect(markdown).toContain("Human reviewer is the only decision-maker")
  })

  it("works with no cross-examinations and states that clearly", () => {
    const markdown = renderProofPackMarkdown(input({ crossExaminations: [] }))

    expect(markdown).toContain("No cross-examinations were generated.")
    expect(markdown).toContain("Candidate comparisons")
    expect(markdown).toContain("Human review decisions")
    expect(markdown).toContain("Audit trail")
  })

  it("states clearly when a candidate-less case has no cross-examinations", () => {
    const markdown = renderProofPackMarkdown(
      input({ candidates: [], crossExaminations: [] })
    )

    expect(markdown).toContain("No cross-examinations were generated.")
    expect(markdown).toContain("Candidate comparisons")
    expect(markdown).toContain("Human review decisions")
    expect(markdown).toContain("Audit trail")
  })

  it("neutralizes untrusted Markdown and HTML while preserving the audit boundary", () => {
    const maliciousFact = {
      id: "fact-1",
      attribute_type: "name",
      raw_value: "<script>fact()</script> [Fact link](javascript:alert(1))",
      normalized_value: "**fact**",
      source_quote: "<img src=x onerror=alert(1)>",
      source_page: 2,
    }
    const malicious = input({
      caseRow: {
        ...caseRow,
        title: '<script>alert("case")</script>\n# Evil case heading',
        description: "[Case link](javascript:alert(1)) **bold**",
      },
      documents: [
        {
          ...documents[0],
          filename: "[Evil document](https://evil.example) <b>bold</b> `code`",
        },
      ],
      mentions: [
        {
          mention: {
            mention_key: "D1:<script>mention()</script>",
            role_in_document: "<b>role</b>",
            display_name: "<script>Maryam()</script>",
          },
          facts: [maliciousFact],
        },
      ],
      candidates: [
        {
          ...candidate,
          id: "candidate:<script>()</script>",
          mentionA: {
            ...candidate.mentionA,
            displayName: "<b>Maryam A</b>",
            mentionKey: "[Mention A](javascript:alert(1))",
            documentFilename: "<script>document-a()</script>",
          },
          mentionB: {
            ...candidate.mentionB,
            displayName: "<b>Maryam B</b>",
            mentionKey: "[Mention B](javascript:alert(1))",
            documentFilename: "<script>document-b()</script>",
          },
          evidence: [
            {
              ...candidate.evidence[0],
              details: {
                html: "<script>evidence()</script>",
                link: "[Evidence](javascript:alert(1))",
              },
            },
          ],
          reviewEvents: [
            {
              ...candidate.reviewEvents[0],
              actorEmail: "<b>evil@example.test</b>",
              note: "<b>Fake decision</b>\n- Fake audit bullet",
            },
          ],
        },
      ],
      crossExaminations: [
        {
          ...crossExaminations[0],
          candidateId: "candidate:<script>()</script>",
          advocateSummary:
            "<script>advocate()</script>\n# Evil AI heading [Advocate](javascript:alert(1))",
          prosecutorSummary: "*** prosecutor ***",
        },
        {
          ...crossExaminations[0],
          candidateId: "candidate:<script>()</script>",
          id: "cross-rejected",
          status: "rejected",
          advocateSummary: "",
          prosecutorSummary: "",
          advocateFactIds: [],
          prosecutorFactIds: [],
          reason: "<script>reason()</script> [Reason](javascript:alert(1))",
        },
      ],
      audit: [
        {
          ...audit[0],
          eventType: "<script>audit()</script> # Evil audit heading",
          actorEmail: "<b>auditor@example.test</b>",
          payload: { html: "<script>payload()</script>" },
        },
      ],
      runs: [
        {
          ...runs[0],
          metadata: {
            html: "<script>metadata()</script>",
            link: "[Run](javascript:alert(1))",
          },
        },
      ],
    })

    const markdown = renderProofPackMarkdown(malicious)

    expect(markdown).not.toContain("<script>")
    expect(markdown).not.toContain("</script>")
    expect(markdown).not.toContain("<b>")
    expect(markdown).not.toContain("<img ")
    expect(markdown).not.toContain("](javascript:")
    expect(markdown).not.toContain("**bold**")
    expect(markdown).not.toContain("*** prosecutor ***")
    expect(
      markdown.split("\n").some((line) => /^#{1,6}\s+Evil/.test(line))
    ).toBe(false)
    expect(markdown).toContain("&lt;script&gt;advocate")
    expect(markdown).toContain("&lt;/script&gt;")
    expect(markdown).toContain("&lt;b&gt;bold&lt;/b&gt;")
    expect(markdown).toContain("\\# Evil AI heading")
    expect(markdown).toContain("\\[Evil document\\]")
    expect(markdown).toContain("Audit artifact — not a legal filing")
    expect(markdown).toContain("Human reviewer is the only decision-maker")
  })

  it("shows rejection and generation-failure reasons while preserving deterministic evidence", () => {
    const markdown = renderProofPackMarkdown({
      ...input(),
      crossExaminations: [
        {
          ...crossExaminations[0],
          id: "cross-rejected",
          status: "rejected",
          advocateSummary: "",
          prosecutorSummary: "",
          advocateFactIds: [],
          prosecutorFactIds: [],
          reason: "advocate_fact_out_of_group",
        },
        {
          ...crossExaminations[0],
          id: "cross-not-generated",
          status: "not_generated",
          reason: "advocate_model_error:MODEL_TIMEOUT",
        },
      ],
    })

    expect(markdown).toContain("status: rejected")
    expect(markdown).toContain("reason: advocate\\_fact\\_out\\_of\\_group")
    expect(markdown).toContain("No AI arguments displayed.")
    expect(markdown).toContain("status: not\\_generated")
    expect(markdown).toContain(
      "reason: advocate\\_model\\_error:MODEL\\_TIMEOUT"
    )
    expect(markdown).toContain("Deterministic comparison is authoritative.")
  })
})
