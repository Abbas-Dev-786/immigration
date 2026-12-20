import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"
import type {
  CaseQuestionRow,
  CaseRow,
  DocumentRow,
  IntakeAnswerRow,
  IntakeSessionRow,
} from "@/lib/supabase/database.types"
import type { AnswerCaseQuestionResult } from "@/lib/inference/ask-case"

vi.mock("@/lib/auth", () => ({ requireCaseOwner: vi.fn() }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }))
vi.mock("@/lib/audit", () => ({ appendCaseEvent: vi.fn() }))
vi.mock("@/lib/rate-limit", () => ({
  caseAiRateLimiter: { check: vi.fn() },
}))
vi.mock("@/lib/data/case-questions", () => ({ insertCaseQuestion: vi.fn() }))
vi.mock("@/lib/data/checklists", () => ({ listChecklistItems: vi.fn() }))
vi.mock("@/lib/data/documents", () => ({ listDocuments: vi.fn() }))
vi.mock("@/lib/data/intakes", () => ({
  listIntakeAnswers: vi.fn(),
  listIntakeSessions: vi.fn(),
}))
vi.mock("@/lib/data/mentions", () => ({
  listCaseMentionsWithFacts: vi.fn(),
  toMentionWithFacts: vi.fn(() => []),
}))
vi.mock("@/lib/data/qa", () => ({ listQaFindings: vi.fn() }))
vi.mock("@/lib/inference/ask-case", () => ({ answerCaseQuestion: vi.fn() }))

import { requireCaseOwner } from "@/lib/auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { appendCaseEvent } from "@/lib/audit"
import { caseAiRateLimiter } from "@/lib/rate-limit"
import { insertCaseQuestion } from "@/lib/data/case-questions"
import { listChecklistItems } from "@/lib/data/checklists"
import { listDocuments } from "@/lib/data/documents"
import { listIntakeAnswers, listIntakeSessions } from "@/lib/data/intakes"
import { listCaseMentionsWithFacts } from "@/lib/data/mentions"
import { listQaFindings } from "@/lib/data/qa"
import { answerCaseQuestion } from "@/lib/inference/ask-case"
import { POST } from "@/app/api/cases/[caseId]/ask/route"

const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!
const USER = { id: "user-1", email: "consultant@example.test" } as const
const ADMIN = { name: "admin" } as never
const SUPABASE = { name: "rls" } as never

const CASE_ROW: CaseRow = {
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

const DOCUMENT: DocumentRow = {
  id: "doc-1",
  case_id: "case-1",
  filename: "passport.pdf",
  mime_type: "application/pdf",
  storage_path: "owner/case/doc-1.pdf",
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

const SESSION: IntakeSessionRow = {
  id: "session-1",
  case_id: "case-1",
  playbook_key: playbook.key,
  playbook_version: playbook.version,
  token_hash: "b".repeat(64),
  status: "completed",
  expires_at: "2026-12-27T09:00:00.000Z",
  revoked_at: null,
  completed_at: "2026-12-20T09:30:00.000Z",
  summary: null,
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

const SERVICE_RESULT: AnswerCaseQuestionResult = {
  status: "answered",
  answer: "The client stated Asha Verma.",
  citations: [
    {
      id: "intake:full_name",
      kind: "intake_answer",
      label: "Client intake — Full legal name",
      excerpt: "Asha Verma",
    },
  ],
  reason: null,
  modelId: "accounts/fireworks/models/glm-5p3-flash",
  promptVersion: "case_qa_v1",
  schemaVersion: "case_answer_schema_v1",
  durationMs: 42,
  attempts: 1,
  usage: { promptTokens: 100, completionTokens: 20, totalTokens: 120 },
}

const RECORD: CaseQuestionRow = {
  id: "question-1",
  case_id: "case-1",
  question: "What name did the client provide?",
  status: "answered",
  answer: SERVICE_RESULT.answer,
  citations: JSON.parse(JSON.stringify(SERVICE_RESULT.citations)) as CaseQuestionRow["citations"],
  reason: null,
  model_id: SERVICE_RESULT.modelId,
  prompt_version: SERVICE_RESULT.promptVersion,
  schema_version: SERVICE_RESULT.schemaVersion,
  duration_ms: 42,
  attempts: 1,
  usage: SERVICE_RESULT.usage === null ? null : (JSON.parse(JSON.stringify(SERVICE_RESULT.usage)) as CaseQuestionRow["usage"]),
  created_by: "user-1",
  created_at: "2026-12-20T10:00:00.000Z",
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireCaseOwner).mockResolvedValue({
    user: USER,
    supabase: SUPABASE,
    caseRow: CASE_ROW,
  })
  vi.mocked(createAdminClient).mockReturnValue(ADMIN)
  vi.mocked(caseAiRateLimiter.check).mockReturnValue({
    allowed: true,
    remaining: 29,
    retryAfterMs: 0,
  })
  vi.mocked(listDocuments).mockResolvedValue([DOCUMENT])
  vi.mocked(listCaseMentionsWithFacts).mockResolvedValue([])
  vi.mocked(listChecklistItems).mockResolvedValue([])
  vi.mocked(listQaFindings).mockResolvedValue([])
  vi.mocked(listIntakeSessions).mockResolvedValue([SESSION])
  vi.mocked(listIntakeAnswers).mockResolvedValue([ANSWER])
  vi.mocked(answerCaseQuestion).mockResolvedValue(SERVICE_RESULT)
  vi.mocked(insertCaseQuestion).mockResolvedValue(RECORD)
  vi.mocked(appendCaseEvent).mockResolvedValue(undefined)
})

describe("POST /api/cases/:id/ask", () => {
  it("answers from the loaded case sources and persists the grounded result", async () => {
    const response = await POST(
      new NextRequest("http://localhost/api/cases/case-1/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "What name did the client provide?" }),
      }),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toEqual({ question: RECORD })
    expect(answerCaseQuestion).toHaveBeenCalledWith({
      question: "What name did the client provide?",
      sources: expect.arrayContaining([
        expect.objectContaining({ id: "intake:full_name", excerpt: "Asha Verma" }),
        expect.objectContaining({ id: "document:doc-1" }),
      ]),
    })
    expect(insertCaseQuestion).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({
        case_id: "case-1",
        question: "What name did the client provide?",
        status: "answered",
        answer: "The client stated Asha Verma.",
        citations: SERVICE_RESULT.citations,
        model_id: SERVICE_RESULT.modelId,
        prompt_version: "case_qa_v1",
        schema_version: "case_answer_schema_v1",
        created_by: "user-1",
      })
    )
    expect(appendCaseEvent).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({
        eventType: "case_question_answered",
        payload: expect.objectContaining({
          questionId: "question-1",
          status: "answered",
          citationCount: 1,
        }),
      })
    )
  })

  it("rejects a too-short question before loading evidence or calling the model", async () => {
    const response = await POST(
      new NextRequest("http://localhost/api/cases/case-1/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "?" }),
      }),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(400)
    expect(answerCaseQuestion).not.toHaveBeenCalled()
    expect(insertCaseQuestion).not.toHaveBeenCalled()
  })
})
