import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"
import type {
  CaseRow,
  IntakeAnswerRow,
  IntakeFollowUpRoundRow,
  IntakeSessionRow,
} from "@/lib/supabase/database.types"
import type { GenerateIntakeFollowUpsResult } from "@/lib/inference/intake-follow-ups"

vi.mock("@/lib/auth", () => ({ requireCaseOwner: vi.fn() }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }))
vi.mock("@/lib/audit", () => ({ appendCaseEvent: vi.fn() }))
vi.mock("@/lib/rate-limit", () => ({
  caseAiRateLimiter: { check: vi.fn() },
}))
vi.mock("@/lib/data/follow-ups", () => ({ insertIntakeFollowUpRound: vi.fn() }))
vi.mock("@/lib/data/intakes", () => ({
  listIntakeAnswers: vi.fn(),
  listIntakeSessions: vi.fn(),
}))
vi.mock("@/lib/inference/intake-follow-ups", () => ({
  generateIntakeFollowUps: vi.fn(),
}))

import { requireCaseOwner } from "@/lib/auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { appendCaseEvent } from "@/lib/audit"
import { caseAiRateLimiter } from "@/lib/rate-limit"
import { insertIntakeFollowUpRound } from "@/lib/data/follow-ups"
import { listIntakeAnswers, listIntakeSessions } from "@/lib/data/intakes"
import { generateIntakeFollowUps } from "@/lib/inference/intake-follow-ups"
import { POST } from "@/app/api/cases/[caseId]/intake/follow-ups/route"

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

const SESSION: IntakeSessionRow = {
  id: "session-1",
  case_id: "case-1",
  playbook_key: playbook.key,
  playbook_version: playbook.version,
  token_hash: "b".repeat(64),
  status: "open",
  expires_at: "2026-12-27T09:00:00.000Z",
  revoked_at: null,
  completed_at: null,
  summary: null,
  summary_status: "not_generated",
  summary_cited_keys: [],
  summary_reason: null,
  created_by: "user-1",
  last_used_at: null,
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
}

const ANSWER: IntakeAnswerRow = {
  id: "answer-1",
  intake_session_id: "session-1",
  question_key: "available_funds",
  answer_text: "About 20 lakh",
  answered_at: "2026-12-20T09:20:00.000Z",
  created_at: "2026-12-20T09:20:00.000Z",
  updated_at: "2026-12-20T09:20:00.000Z",
}

const SERVICE_RESULT: GenerateIntakeFollowUpsResult = {
  status: "valid",
  followUps: [
    {
      question: "Which bank accounts hold the available funds?",
      reason: "The answer gives an approximate total without account details.",
      questionKeys: ["available_funds"],
    },
  ],
  citedQuestionKeys: ["available_funds"],
  reason: null,
  modelId: "accounts/fireworks/models/glm-5p3-flash",
  promptVersion: "intake_follow_up_v1",
  schemaVersion: "intake_follow_up_schema_v1",
  durationMs: 25,
  attempts: 1,
  usage: { promptTokens: 80, completionTokens: 30, totalTokens: 110 },
}

const ROUND: IntakeFollowUpRoundRow = {
  id: "round-1",
  case_id: "case-1",
  intake_session_id: "session-1",
  status: "valid",
  follow_ups: JSON.parse(JSON.stringify(SERVICE_RESULT.followUps)) as IntakeFollowUpRoundRow["follow_ups"],
  cited_question_keys: ["available_funds"],
  reason: null,
  model_id: SERVICE_RESULT.modelId,
  prompt_version: SERVICE_RESULT.promptVersion,
  schema_version: SERVICE_RESULT.schemaVersion,
  duration_ms: 25,
  attempts: 1,
  usage: SERVICE_RESULT.usage === null ? null : (JSON.parse(JSON.stringify(SERVICE_RESULT.usage)) as IntakeFollowUpRoundRow["usage"]),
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
  vi.mocked(listIntakeSessions).mockResolvedValue([SESSION])
  vi.mocked(listIntakeAnswers).mockResolvedValue([ANSWER])
  vi.mocked(generateIntakeFollowUps).mockResolvedValue(SERVICE_RESULT)
  vi.mocked(insertIntakeFollowUpRound).mockResolvedValue(ROUND)
  vi.mocked(appendCaseEvent).mockResolvedValue(undefined)
})

describe("POST /api/cases/:id/intake/follow-ups", () => {
  it("generates, stores, and audits a separate follow-up round", async () => {
    const response = await POST(
      new NextRequest("http://localhost/api/cases/case-1/intake/follow-ups", {
        method: "POST",
      }),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toEqual({ round: ROUND })
    expect(generateIntakeFollowUps).toHaveBeenCalledWith({
      playbook,
      answers: { available_funds: "About 20 lakh" },
    })
    expect(insertIntakeFollowUpRound).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({
        case_id: "case-1",
        intake_session_id: "session-1",
        status: "valid",
        cited_question_keys: ["available_funds"],
        model_id: SERVICE_RESULT.modelId,
        prompt_version: "intake_follow_up_v1",
        schema_version: "intake_follow_up_schema_v1",
        created_by: "user-1",
      })
    )
    expect(appendCaseEvent).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({
        eventType: "intake_follow_ups_generated",
        payload: expect.objectContaining({
          roundId: "round-1",
          followUpCount: 1,
          citedQuestionCount: 1,
        }),
      })
    )
  })

  it("rejects generation when no client answers exist yet", async () => {
    vi.mocked(listIntakeAnswers).mockResolvedValue([])
    const response = await POST(
      new NextRequest("http://localhost/api/cases/case-1/intake/follow-ups", {
        method: "POST",
      }),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(400)
    expect(generateIntakeFollowUps).not.toHaveBeenCalled()
    expect(insertIntakeFollowUpRound).not.toHaveBeenCalled()
  })
})
