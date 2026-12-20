import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"
import type {
  CaseRow,
  IntakeAnswerRow,
  IntakeSessionRow,
} from "@/lib/supabase/database.types"

vi.mock("@/lib/auth", () => ({
  requireCaseOwner: vi.fn(),
}))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }))
vi.mock("@/lib/data/intakes", () => ({
  createIntakeSession: vi.fn(),
  getActiveIntakeSession: vi.fn(),
  upsertIntakeAnswer: vi.fn(),
  touchIntakeSession: vi.fn(),
  listIntakeAnswers: vi.fn(),
  updateIntakeSession: vi.fn(),
}))
vi.mock("@/lib/audit", () => ({ appendCaseEvent: vi.fn() }))
vi.mock("@/lib/inference/intake-summary", () => ({ summarizeIntake: vi.fn() }))

import { requireCaseOwner } from "@/lib/auth"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  createIntakeSession,
  getActiveIntakeSession,
  listIntakeAnswers,
  touchIntakeSession,
  updateIntakeSession,
  upsertIntakeAnswer,
} from "@/lib/data/intakes"
import { appendCaseEvent } from "@/lib/audit"
import { summarizeIntake } from "@/lib/inference/intake-summary"
import { POST as createIntakeLinkRoute } from "@/app/api/cases/[caseId]/intake-link/route"
import { POST as saveAnswerRoute } from "@/app/api/intake/[token]/answers/route"
import { POST as completeIntakeRoute } from "@/app/api/intake/[token]/complete/route"

const requireCaseOwnerMock = vi.mocked(requireCaseOwner)
const createAdminClientMock = vi.mocked(createAdminClient)
const createIntakeSessionMock = vi.mocked(createIntakeSession)
const getActiveIntakeSessionMock = vi.mocked(getActiveIntakeSession)
const upsertIntakeAnswerMock = vi.mocked(upsertIntakeAnswer)
const touchIntakeSessionMock = vi.mocked(touchIntakeSession)
const listIntakeAnswersMock = vi.mocked(listIntakeAnswers)
const updateIntakeSessionMock = vi.mocked(updateIntakeSession)
const appendCaseEventMock = vi.mocked(appendCaseEvent)
const summarizeIntakeMock = vi.mocked(summarizeIntake)

const USER = { id: "user-1", email: "consultant@example.test" } as const
const ADMIN = { name: "admin-client" } as never
const SUPABASE = { name: "rls-client" } as never
const TOKEN = "a".repeat(43)
const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!

const CASE_ROW: CaseRow = {
  id: "case-1",
  owner_id: "user-1",
  title: "Asha — study permit",
  description: null,
  status: "draft",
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

function answerRows(): IntakeAnswerRow[] {
  return playbook.questions
    .filter((question) => question.required)
    .map((question, index) => ({
      id: `answer-${String(index + 1)}`,
      intake_session_id: "session-1",
      question_key: question.key,
      answer_text:
        question.key === "full_name"
          ? "Asha Verma"
          : question.key === "date_of_birth"
            ? "1990-03-21"
            : question.key === "passport_expiry"
              ? "2030-05-01"
              : question.type === "boolean"
                ? "no"
                : question.type === "date"
                  ? "2027-01-01"
                  : "Example answer",
      answered_at: "2026-12-20T09:30:00.000Z",
      created_at: "2026-12-20T09:30:00.000Z",
      updated_at: "2026-12-20T09:30:00.000Z",
    }))
}

beforeEach(() => {
  vi.clearAllMocks()
  requireCaseOwnerMock.mockResolvedValue({
    user: USER,
    supabase: SUPABASE,
    caseRow: CASE_ROW,
  })
  createAdminClientMock.mockReturnValue(ADMIN)
  createIntakeSessionMock.mockResolvedValue({
    session: SESSION,
    token: TOKEN,
    path: `/intake/${TOKEN}`,
  })
  getActiveIntakeSessionMock.mockResolvedValue(SESSION)
  upsertIntakeAnswerMock.mockResolvedValue(answerRows()[0]!)
  touchIntakeSessionMock.mockResolvedValue(undefined)
  listIntakeAnswersMock.mockResolvedValue(answerRows())
  updateIntakeSessionMock.mockResolvedValue({
    ...SESSION,
    status: "completed",
    completed_at: "2026-12-20T10:00:00.000Z",
    summary_status: "valid",
  })
  summarizeIntakeMock.mockResolvedValue({
    status: "valid",
    summary: {
      overview: "Asha is applying to study.",
      keyFacts: [
        {
          label: "Applicant",
          value: "Asha Verma",
          questionKeys: ["full_name"],
        },
      ],
      followUpQuestions: [],
      citedQuestionKeys: ["full_name"],
    },
    citedQuestionKeys: ["full_name"],
    reason: null,
  })
  appendCaseEventMock.mockResolvedValue(undefined)
})

describe("POST /api/cases/:id/intake-link", () => {
  it("creates an expiring intake link for the case playbook", async () => {
    const response = await createIntakeLinkRoute(
      new NextRequest("http://localhost/api/cases/case-1/intake-link", {
        method: "POST",
      }),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toEqual({
      path: `/intake/${TOKEN}`,
      expiresAt: SESSION.expires_at,
      playbookName: playbook.name,
    })
    expect(createIntakeSessionMock).toHaveBeenCalledWith(ADMIN, {
      caseId: "case-1",
      playbookKey: playbook.key,
      playbookVersion: playbook.version,
      createdBy: "user-1",
    })
    expect(appendCaseEventMock).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({ eventType: "intake_link_created" })
    )
  })

  it("rejects legacy cases without a playbook", async () => {
    requireCaseOwnerMock.mockResolvedValue({
      user: USER,
      supabase: SUPABASE,
      caseRow: { ...CASE_ROW, playbook_key: null, playbook_version: null },
    })

    const response = await createIntakeLinkRoute(
      new NextRequest("http://localhost/api/cases/case-1/intake-link", {
        method: "POST",
      }),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(400)
    expect(createIntakeSessionMock).not.toHaveBeenCalled()
  })
})

describe("POST /api/intake/:token/answers", () => {
  it("validates and upserts one answer for the token's playbook", async () => {
    const response = await saveAnswerRoute(
      new NextRequest("http://localhost/api/intake/token/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question_key: "full_name",
          answer: "  Asha Verma  ",
        }),
      }),
      { params: Promise.resolve({ token: TOKEN }) }
    )

    expect(response.status).toBe(200)
    expect(upsertIntakeAnswerMock).toHaveBeenCalledWith(ADMIN, {
      sessionId: "session-1",
      questionKey: "full_name",
      answerText: "Asha Verma",
    })
    expect(touchIntakeSessionMock).toHaveBeenCalledWith(ADMIN, "session-1")
  })

  it("rejects unknown question keys and invalid token sessions", async () => {
    const unknown = await saveAnswerRoute(
      new NextRequest("http://localhost/api/intake/token/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question_key: "invented", answer: "x" }),
      }),
      { params: Promise.resolve({ token: TOKEN }) }
    )
    expect(unknown.status).toBe(400)
    expect(upsertIntakeAnswerMock).not.toHaveBeenCalled()

    getActiveIntakeSessionMock.mockResolvedValue(null)
    const expired = await saveAnswerRoute(
      new NextRequest("http://localhost/api/intake/token/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question_key: "full_name",
          answer: "Asha Verma",
        }),
      }),
      { params: Promise.resolve({ token: TOKEN }) }
    )
    expect(expired.status).toBe(404)
  })
})

describe("POST /api/intake/:token/complete", () => {
  it("blocks completion until every required question is answered", async () => {
    listIntakeAnswersMock.mockResolvedValue(answerRows().slice(0, 2))

    const response = await completeIntakeRoute(
      new NextRequest("http://localhost/api/intake/token/complete", {
        method: "POST",
      }),
      { params: Promise.resolve({ token: TOKEN }) }
    )

    expect(response.status).toBe(400)
    const body = (await response.json()) as {
      error: { details?: { missingQuestionKeys?: string[] } }
    }
    expect(body.error.details?.missingQuestionKeys).toContain("passport_number")
    expect(summarizeIntakeMock).not.toHaveBeenCalled()
    expect(updateIntakeSessionMock).not.toHaveBeenCalled()
  })

  it("generates a grounded summary and persists completion", async () => {
    const response = await completeIntakeRoute(
      new NextRequest("http://localhost/api/intake/token/complete", {
        method: "POST",
      }),
      { params: Promise.resolve({ token: TOKEN }) }
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      summary: {
        status: "valid",
        citedQuestionKeys: ["full_name"],
      },
    })
    expect(summarizeIntakeMock).toHaveBeenCalledWith({
      playbook,
      answers: expect.objectContaining({ full_name: "Asha Verma" }),
    })
    expect(updateIntakeSessionMock).toHaveBeenCalledWith(
      ADMIN,
      "session-1",
      expect.objectContaining({
        status: "completed",
        summary_status: "valid",
        summary_cited_keys: ["full_name"],
        completed_at: expect.any(String),
      })
    )
    expect(appendCaseEventMock).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({ eventType: "intake_completed" })
    )
  })

  it("still completes when model generation fails", async () => {
    summarizeIntakeMock.mockResolvedValue({
      status: "not_generated",
      summary: null,
      citedQuestionKeys: [],
      reason: "MODEL_TIMEOUT",
    })
    updateIntakeSessionMock.mockResolvedValue({
      ...SESSION,
      status: "completed",
      summary_status: "not_generated",
    })

    const response = await completeIntakeRoute(
      new NextRequest("http://localhost/api/intake/token/complete", {
        method: "POST",
      }),
      { params: Promise.resolve({ token: TOKEN }) }
    )

    expect(response.status).toBe(200)
    expect(updateIntakeSessionMock).toHaveBeenCalledWith(
      ADMIN,
      "session-1",
      expect.objectContaining({
        status: "completed",
        summary_status: "not_generated",
        summary_reason: "MODEL_TIMEOUT",
      })
    )
  })
})
