import { beforeEach, describe, expect, it, vi } from "vitest"

import { NextRequest } from "next/server"

import { AppError } from "@/lib/errors"
import type { CrossExaminationRecord } from "@/lib/data/cross-examinations"
import type { ProofPackMentionInput, ProofPackResult } from "@/lib/proof-pack"
import type {
  AuditEventItem,
  CandidateWithEvidence,
  CaseRow,
  DocumentRow,
  ProcessingRunRow,
} from "@/lib/types"

vi.mock("@/lib/auth", () => ({
  requireCaseOwner: vi.fn(),
}))

vi.mock("@/lib/data/audit", () => ({
  listAuditEvents: vi.fn(),
}))

vi.mock("@/lib/data/candidates", () => ({
  listCandidatesForCase: vi.fn(),
}))

vi.mock("@/lib/data/cross-examinations", () => ({
  listCrossExaminationsForCase: vi.fn(),
}))

vi.mock("@/lib/data/documents", () => ({
  listDocuments: vi.fn(),
}))

vi.mock("@/lib/data/mentions", () => ({
  listCaseMentionsWithFacts: vi.fn(),
}))

vi.mock("@/lib/data/runs", () => ({
  listRuns: vi.fn(),
}))

vi.mock("@/lib/proof-pack", () => ({
  buildProofPack: vi.fn(),
  renderProofPackMarkdown: vi.fn(),
}))

import { requireCaseOwner } from "@/lib/auth"
import { listAuditEvents } from "@/lib/data/audit"
import { listCandidatesForCase } from "@/lib/data/candidates"
import { listCrossExaminationsForCase } from "@/lib/data/cross-examinations"
import { listDocuments } from "@/lib/data/documents"
import { listCaseMentionsWithFacts } from "@/lib/data/mentions"
import { listRuns } from "@/lib/data/runs"
import { buildProofPack, renderProofPackMarkdown } from "@/lib/proof-pack"
import { GET } from "@/app/api/cases/[caseId]/proof-pack/route"

const requireCaseOwnerMock = vi.mocked(requireCaseOwner)
const listAuditEventsMock = vi.mocked(listAuditEvents)
const listCandidatesForCaseMock = vi.mocked(listCandidatesForCase)
const listCrossExaminationsForCaseMock = vi.mocked(listCrossExaminationsForCase)
const listDocumentsMock = vi.mocked(listDocuments)
const listCaseMentionsWithFactsMock = vi.mocked(listCaseMentionsWithFacts)
const listRunsMock = vi.mocked(listRuns)
const buildProofPackMock = vi.mocked(buildProofPack)
const renderProofPackMarkdownMock = vi.mocked(renderProofPackMarkdown)

const USER = { id: "user-1", email: "owner@example.test" }
const SUPABASE = { name: "request-scoped-rls-client" } as never

const CASE_ROW: CaseRow = {
  id: "case-1",
  owner_id: "user-1",
  title: "Synthetic identity case",
  description: "Synthetic demo documents",
  status: "review",
  is_synthetic: true,
  client_id: null,
  template_key: null,
  playbook_key: null,
  playbook_version: null,
  created_at: "2026-12-17T10:00:00.000Z",
  updated_at: "2026-12-17T10:30:00.000Z",
}

const DOCUMENTS: DocumentRow[] = [
  {
    id: "document-1",
    case_id: "case-1",
    filename: "passport.pdf",
    mime_type: "application/pdf",
    storage_path: "user-1/case-1/document-1.pdf",
    file_sha256: "sha-256",
    page_count: 2,
    status: "completed",
    error_code: null,
    error_message: null,
    extraction_run_id: null,
    checklist_item_id: null,
    upload_source: "consultant",
    created_at: "2026-12-17T10:01:00.000Z",
    updated_at: "2026-12-17T10:02:00.000Z",
  },
]

const MENTIONS: ProofPackMentionInput[] = [
  {
    mention: {
      mention_key: "passport-holder",
      role_in_document: "passport holder",
      display_name: "MARYAM RAHIMI",
    },
    facts: [
      {
        id: "fact-1",
        attribute_type: "name",
        raw_value: "MARYAM RAHIMI",
        normalized_value: "maryam rahimi",
        source_quote: "Given names: MARYAM",
        source_page: 1,
      },
    ],
  },
]

const CANDIDATES: CandidateWithEvidence[] = []
const CROSS_EXAMINATIONS: CrossExaminationRecord[] = [
  {
    id: "cross-examination-1",
    candidateId: "candidate-1",
    status: "valid",
    advocateSummary: "The normalized names agree.",
    prosecutorSummary: "The passport numbers conflict.",
    advocateFactIds: ["fact-1"],
    prosecutorFactIds: ["fact-2"],
    reason: null,
    generatedAt: "2026-12-17T10:20:00.000Z",
    modelId: "accounts/fireworks/models/glm-5p3-flash",
    promptVersion: "cross_examination_v1",
    schemaVersion: "cross_examination_schema_v1",
  },
]
const AUDIT: AuditEventItem[] = [
  {
    id: "audit-1",
    source: "case",
    eventType: "case.created",
    actorEmail: "owner@example.test",
    payload: { caseId: "case-1" },
    createdAt: "2026-12-17T10:00:00.000Z",
  },
]
const RUNS = [
  {
    id: "run-1",
    case_id: "case-1",
    model_id: "accounts/fireworks/models/glm-5p3-flash",
    prompt_version: "extraction_v1",
    schema_version: "extraction_schema_v1",
    normalization_version: "normalization_v1",
    ranking_version: "ranking_v1",
    concurrency_limit: 2,
    mode: "concurrent",
    status: "completed",
    started_at: "2026-12-17T10:01:00.000Z",
    completed_at: "2026-12-17T10:02:00.000Z",
    duration_ms: 1000,
    metadata: {},
    created_at: "2026-12-17T10:02:00.000Z",
  },
] as ProcessingRunRow[]

const PROOF_PACK: ProofPackResult = {
  case: {
    id: CASE_ROW.id,
    title: CASE_ROW.title,
    description: CASE_ROW.description,
    status: CASE_ROW.status,
    isSynthetic: CASE_ROW.is_synthetic,
    createdAt: CASE_ROW.created_at,
    updatedAt: CASE_ROW.updated_at,
  },
  documents: DOCUMENTS,
  factLedger: [
    {
      id: "fact-1",
      mentionKey: "passport-holder",
      roleInDocument: "passport holder",
      displayName: "MARYAM RAHIMI",
      attributeType: "name",
      rawValue: "MARYAM RAHIMI",
      normalizedValue: "maryam rahimi",
      sourceQuote: "Given names: MARYAM",
      sourcePage: 1,
    },
  ],
  candidates: [],
  crossExaminations: CROSS_EXAMINATIONS,
  audit: AUDIT,
  runs: RUNS,
}

const CONTEXT = {
  params: Promise.resolve({ caseId: "case-1" }),
}

function request(format: string): NextRequest {
  return new NextRequest(
    `http://localhost/api/cases/case-1/proof-pack?format=${format}`
  )
}

function mockSuccessfulCaseData(): void {
  requireCaseOwnerMock.mockResolvedValue({
    user: USER,
    supabase: SUPABASE,
    caseRow: CASE_ROW,
  })
  listDocumentsMock.mockResolvedValue(DOCUMENTS)
  listCaseMentionsWithFactsMock.mockResolvedValue([
    {
      mention: {
        id: "mention-1",
        document_id: "document-1",
        mention_key: "passport-holder",
        role_in_document: "passport holder",
        display_name: "MARYAM RAHIMI",
        extraction_status: "complete",
        created_at: "2026-12-17T10:01:30.000Z",
      },
      facts: [
        {
          id: "fact-1",
          person_mention_id: "mention-1",
          attribute_type: "name",
          raw_value: "MARYAM RAHIMI",
          normalized_value: "maryam rahimi",
          normalization_method: "lowercase_trim",
          calendar_system: null,
          identifier_type: null,
          relationship_role: null,
          relationship_person: null,
          source_page: 1,
          source_quote: "Given names: MARYAM",
          source_locator_status: "verified",
          ambiguity_status: "none",
          extraction_model_id: null,
          created_at: "2026-12-17T10:01:31.000Z",
        },
      ],
    },
  ])
  listCandidatesForCaseMock.mockResolvedValue(CANDIDATES)
  listCrossExaminationsForCaseMock.mockResolvedValue(CROSS_EXAMINATIONS)
  listAuditEventsMock.mockResolvedValue(AUDIT)
  listRunsMock.mockResolvedValue(RUNS)
  buildProofPackMock.mockReturnValue(PROOF_PACK)
}

beforeEach(() => {
  vi.clearAllMocks()
  mockSuccessfulCaseData()
})

describe("GET /api/cases/:id/proof-pack", () => {
  it("returns markdown for the case owner", async () => {
    renderProofPackMarkdownMock.mockReturnValue("# IdentityGraph proof pack")

    const response = await GET(request("md"), CONTEXT)

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/markdown")
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="identitygraph-proof-pack-case-1.md"'
    )
    expect(response.headers.get("cache-control")).toBe("no-store")
    await expect(response.text()).resolves.toBe("# IdentityGraph proof pack")
    expect(listDocumentsMock).toHaveBeenCalledWith(SUPABASE, "case-1")
    expect(listCaseMentionsWithFactsMock).toHaveBeenCalledWith(
      SUPABASE,
      "case-1"
    )
    expect(listCandidatesForCaseMock).toHaveBeenCalledWith(SUPABASE, "case-1")
    expect(listCrossExaminationsForCaseMock).toHaveBeenCalledWith(
      SUPABASE,
      "case-1"
    )
    expect(listAuditEventsMock).toHaveBeenCalledWith(SUPABASE, "case-1", USER)
    expect(listRunsMock).toHaveBeenCalledWith(SUPABASE, "case-1")
    expect(buildProofPackMock).toHaveBeenCalledWith({
      caseRow: CASE_ROW,
      documents: DOCUMENTS,
      mentions: MENTIONS,
      candidates: CANDIDATES,
      crossExaminations: CROSS_EXAMINATIONS,
      audit: AUDIT,
      runs: RUNS,
      exportedAt: expect.any(String),
    })
    expect(renderProofPackMarkdownMock).toHaveBeenCalledTimes(1)
  })

  it("returns json for the case owner", async () => {
    const response = await GET(request("json"), CONTEXT)

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("application/json")
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="identitygraph-proof-pack-case-1.json"'
    )
    expect(response.headers.get("cache-control")).toBe("no-store")
    await expect(response.json()).resolves.toEqual({
      exportedAt: expect.any(String),
      ...PROOF_PACK,
    })
    expect(renderProofPackMarkdownMock).not.toHaveBeenCalled()
  })

  it("returns 404 for a non-owner without loading case data", async () => {
    requireCaseOwnerMock.mockRejectedValue(
      new AppError("NOT_FOUND", {
        message: "The requested case was not found.",
      })
    )

    const response = await GET(request("md"), CONTEXT)

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "NOT_FOUND",
        message: "The requested case was not found.",
      },
    })
    expect(listDocumentsMock).not.toHaveBeenCalled()
    expect(listCaseMentionsWithFactsMock).not.toHaveBeenCalled()
    expect(listCandidatesForCaseMock).not.toHaveBeenCalled()
    expect(listCrossExaminationsForCaseMock).not.toHaveBeenCalled()
    expect(listAuditEventsMock).not.toHaveBeenCalled()
    expect(listRunsMock).not.toHaveBeenCalled()
    expect(buildProofPackMock).not.toHaveBeenCalled()
    expect(renderProofPackMarkdownMock).not.toHaveBeenCalled()
  })

  it("rejects unsupported formats", async () => {
    const response = await GET(request("pdf"), CONTEXT)

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Unsupported proof-pack format. Use `json` or `md`.",
      },
    })
    expect(buildProofPackMock).not.toHaveBeenCalled()
  })
})
