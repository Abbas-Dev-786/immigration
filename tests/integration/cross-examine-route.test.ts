import { beforeEach, describe, expect, it, vi } from "vitest"

import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import type { CrossExaminationRecord } from "@/lib/data/cross-examinations"
import type { CandidateWithEvidence } from "@/lib/types"

vi.mock("@/lib/auth", () => ({
  requireUser: vi.fn(),
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(),
}))

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}))

vi.mock("@/lib/data/candidates", () => ({
  listCandidatesForCase: vi.fn(),
}))

vi.mock("@/lib/inference/cross-examine", () => ({
  crossExamineCandidate: vi.fn(),
}))

vi.mock("@/lib/data/cross-examinations", () => ({
  insertCrossExamination: vi.fn(),
}))

import { requireUser } from "@/lib/auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { listCandidatesForCase } from "@/lib/data/candidates"
import { crossExamineCandidate } from "@/lib/inference/cross-examine"
import { insertCrossExamination } from "@/lib/data/cross-examinations"
import { POST } from "@/app/api/candidates/[candidateId]/cross-examine/route"

const requireUserMock = vi.mocked(requireUser)
const createServerSupabaseClientMock = vi.mocked(createServerSupabaseClient)
const createAdminClientMock = vi.mocked(createAdminClient)
const listCandidatesForCaseMock = vi.mocked(listCandidatesForCase)
const crossExamineCandidateMock = vi.mocked(crossExamineCandidate)
const insertCrossExaminationMock = vi.mocked(insertCrossExamination)

function makeRlsScopedCandidateQuery(
  authenticatedUserId: string,
  candidate: { id: string; case_id: string }
) {
  const data = authenticatedUserId === "user-1" ? candidate : null
  return {
    from: (table: string) => {
      expect(table).toBe("candidate_matches")
      return {
        select: (columns: string) => {
          expect(columns).toBe("id, case_id")
          return {
            eq: (column: string, value: string) => {
              expect(column).toBe("id")
              expect(value).toBe("candidate-1")
              return {
                maybeSingle: async () => ({ data, error: null }),
              }
            },
          }
        },
      }
    },
  }
}

const CANDIDATE: CandidateWithEvidence = {
  id: "candidate-1",
  caseId: "case-1",
  rankingScore: 91.2,
  rankingBreakdown: { coverage: 0.8 },
  reviewLabel: "high_support_needs_review",
  reviewStatus: "needs_review",
  conflictCount: 1,
  explanation: null,
  explanationFactIds: [],
  explanationStatus: "not_generated",
  mentionA: {
    id: "mention-a",
    mentionKey: "passport-holder",
    displayName: "MARYAM RAHIMI",
    roleInDocument: "passport holder",
    documentId: "document-a",
    documentFilename: "passport.pdf",
    facts: [
      {
        id: "fact-a-name",
        person_mention_id: "mention-a",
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
        created_at: "2026-12-17T10:00:00.000Z",
      },
      {
        id: "fact-a-dob",
        person_mention_id: "mention-a",
        attribute_type: "dob",
        raw_value: "21 MAR 1990",
        normalized_value: "1990-03-21",
        normalization_method: "date_iso",
        calendar_system: "gregorian",
        identifier_type: null,
        relationship_role: null,
        relationship_person: null,
        source_page: 1,
        source_quote: "Date of birth: 21 MAR 1990",
        source_locator_status: "verified",
        ambiguity_status: "none",
        extraction_model_id: null,
        created_at: "2026-12-17T10:00:00.000Z",
      },
    ],
  },
  mentionB: {
    id: "mention-b",
    mentionKey: "birth-certificate-subject",
    displayName: "مریم رحیمی",
    roleInDocument: "subject",
    documentId: "document-b",
    documentFilename: "birth-certificate.pdf",
    facts: [
      {
        id: "fact-b-name",
        person_mention_id: "mention-b",
        attribute_type: "name",
        raw_value: "مریم رحیمی",
        normalized_value: "maryam rahimi",
        normalization_method: "transliteration_v1",
        calendar_system: null,
        identifier_type: null,
        relationship_role: null,
        relationship_person: null,
        source_page: 1,
        source_quote: "نام: مریم رحیمی",
        source_locator_status: "verified",
        ambiguity_status: "none",
        extraction_model_id: null,
        created_at: "2026-12-17T10:00:01.000Z",
      },
      {
        id: "fact-b-dob",
        person_mention_id: "mention-b",
        attribute_type: "dob",
        raw_value: "۱ فروردین ۱۳۶۹",
        normalized_value: "1990-03-21",
        normalization_method: "jalali_to_gregorian",
        calendar_system: "jalali",
        identifier_type: null,
        relationship_role: null,
        relationship_person: null,
        source_page: 1,
        source_quote: "تاریخ تولد: ۱ فروردین ۱۳۶۹",
        source_locator_status: "verified",
        ambiguity_status: "none",
        extraction_model_id: null,
        created_at: "2026-12-17T10:00:01.000Z",
      },
    ],
  },
  evidence: [
    {
      id: "evidence-name",
      attributeType: "name",
      factAId: "fact-a-name",
      factBId: "fact-b-name",
      comparisonStatus: "agree",
      comparisonMethod: "name_exact_after_normalization",
      details: { reason: "Names agree after transliteration" },
    },
    {
      id: "evidence-dob",
      attributeType: "dob",
      factAId: "fact-a-dob",
      factBId: "fact-b-dob",
      comparisonStatus: "conflict",
      comparisonMethod: "date_calendar_converted",
      details: { reason: "Dates disagree after calendar conversion" },
    },
  ],
  reviewEvents: [],
}

const RECORD: CrossExaminationRecord = {
  id: "cross-examination-1",
  candidateId: "candidate-1",
  status: "valid",
  advocateSummary: "The normalized names agree.",
  prosecutorSummary: "The converted dates conflict.",
  advocateFactIds: ["fact-a-name", "fact-b-name"],
  prosecutorFactIds: ["fact-a-dob", "fact-b-dob"],
  reason: null,
  generatedAt: "2026-12-17T10:01:00.000Z",
  modelId: "accounts/fireworks/models/glm-5p3-flash",
  promptVersion: "cross_examination_v1",
  schemaVersion: "cross_examination_schema_v1",
}

const REQUEST = {} as NextRequest
const CONTEXT: RouteParams<{ candidateId: string }> = {
  params: Promise.resolve({ candidateId: "candidate-1" }),
}

beforeEach(() => {
  vi.clearAllMocks()
  requireUserMock.mockResolvedValue({
    id: "user-1",
    email: "owner@example.test",
  })
})

describe("POST /api/candidates/:id/cross-examine", () => {
  it("returns a cross examination for the case owner", async () => {
    const admin = { name: "admin" } as never
    createServerSupabaseClientMock.mockResolvedValue(
      makeRlsScopedCandidateQuery("user-1", {
        id: "candidate-1",
        case_id: "case-1",
      }) as never
    )
    createAdminClientMock.mockReturnValue(admin)
    listCandidatesForCaseMock.mockResolvedValue([CANDIDATE])
    crossExamineCandidateMock.mockResolvedValue({
      status: "valid",
      advocateSummary: "The normalized names agree.",
      prosecutorSummary: "The converted dates conflict.",
      advocateFactIds: ["fact-a-name", "fact-b-name"],
      prosecutorFactIds: ["fact-a-dob", "fact-b-dob"],
      reason: null,
    })
    insertCrossExaminationMock.mockResolvedValue(RECORD)

    const response = await POST(REQUEST, CONTEXT)

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ crossExamination: RECORD })
    expect(listCandidatesForCaseMock).toHaveBeenCalledWith(admin, "case-1")
    expect(crossExamineCandidateMock).toHaveBeenCalledWith({
      candidateId: "candidate-1",
      mentionA: {
        document: "passport.pdf",
        role: "passport holder",
        displayName: "MARYAM RAHIMI",
      },
      mentionB: {
        document: "birth-certificate.pdf",
        role: "subject",
        displayName: "مریم رحیمی",
      },
      ranking: {
        score: 91.2,
        label: "high_support_needs_review",
        coverage: 0.8,
        conflicts: 1,
      },
      evidence: [
        {
          attributeType: "name",
          comparisonStatus: "agree",
          comparisonMethod: "name_exact_after_normalization",
          details: { reason: "Names agree after transliteration" },
          factA: {
            id: "fact-a-name",
            attributeType: "name",
            rawValue: "MARYAM RAHIMI",
            sourceQuote: "Given names: MARYAM",
            sourcePage: 1,
          },
          factB: {
            id: "fact-b-name",
            attributeType: "name",
            rawValue: "مریم رحیمی",
            sourceQuote: "نام: مریم رحیمی",
            sourcePage: 1,
          },
        },
        {
          attributeType: "dob",
          comparisonStatus: "conflict",
          comparisonMethod: "date_calendar_converted",
          details: { reason: "Dates disagree after calendar conversion" },
          factA: {
            id: "fact-a-dob",
            attributeType: "dob",
            rawValue: "21 MAR 1990",
            sourceQuote: "Date of birth: 21 MAR 1990",
            sourcePage: 1,
          },
          factB: {
            id: "fact-b-dob",
            attributeType: "dob",
            rawValue: "۱ فروردین ۱۳۶۹",
            sourceQuote: "تاریخ تولد: ۱ فروردین ۱۳۶۹",
            sourcePage: 1,
          },
        },
      ],
    })
    expect(insertCrossExaminationMock).toHaveBeenCalledWith(admin, {
      candidate_match_id: "candidate-1",
      status: "valid",
      advocate_summary: "The normalized names agree.",
      prosecutor_summary: "The converted dates conflict.",
      advocate_fact_ids: ["fact-a-name", "fact-b-name"],
      prosecutor_fact_ids: ["fact-a-dob", "fact-b-dob"],
      reason: null,
      model_id: "accounts/fireworks/models/glm-5p3-flash",
      prompt_version: "cross_examination_v1",
      schema_version: "cross_examination_schema_v1",
    })
  })

  it("persists an immutable rejected record when citations are invalid", async () => {
    const admin = { name: "admin" } as never
    createServerSupabaseClientMock.mockResolvedValue(
      makeRlsScopedCandidateQuery("user-1", {
        id: "candidate-1",
        case_id: "case-1",
      }) as never
    )
    createAdminClientMock.mockReturnValue(admin)
    listCandidatesForCaseMock.mockResolvedValue([CANDIDATE])
    crossExamineCandidateMock.mockResolvedValue({
      status: "rejected",
      advocateSummary: null,
      prosecutorSummary: null,
      advocateFactIds: [],
      prosecutorFactIds: [],
      reason: "advocate_fact_out_of_group",
    })
    const rejectedRecord: CrossExaminationRecord = {
      ...RECORD,
      status: "rejected",
      advocateSummary: "",
      prosecutorSummary: "",
      advocateFactIds: [],
      prosecutorFactIds: [],
      reason: "advocate_fact_out_of_group",
    }
    insertCrossExaminationMock.mockResolvedValue(rejectedRecord)

    const response = await POST(REQUEST, CONTEXT)

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      crossExamination: rejectedRecord,
    })
    expect(crossExamineCandidateMock).toHaveBeenCalledOnce()
    expect(insertCrossExaminationMock).toHaveBeenCalledWith(admin, {
      candidate_match_id: "candidate-1",
      status: "rejected",
      advocate_summary: "",
      prosecutor_summary: "",
      advocate_fact_ids: [],
      prosecutor_fact_ids: [],
      reason: "advocate_fact_out_of_group",
      model_id: "accounts/fireworks/models/glm-5p3-flash",
      prompt_version: "cross_examination_v1",
      schema_version: "cross_examination_schema_v1",
    })
  })

  it("persists and returns a deterministic not_generated result when a model call fails", async () => {
    const admin = { name: "admin" } as never
    createServerSupabaseClientMock.mockResolvedValue(
      makeRlsScopedCandidateQuery("user-1", {
        id: "candidate-1",
        case_id: "case-1",
      }) as never
    )
    createAdminClientMock.mockReturnValue(admin)
    listCandidatesForCaseMock.mockResolvedValue([CANDIDATE])
    crossExamineCandidateMock.mockResolvedValue({
      status: "not_generated",
      advocateSummary: null,
      prosecutorSummary: null,
      advocateFactIds: [],
      prosecutorFactIds: [],
      reason: "advocate_model_error:MODEL_TIMEOUT",
    })
    const notGeneratedRecord: CrossExaminationRecord = {
      ...RECORD,
      status: "not_generated",
      advocateSummary: "",
      prosecutorSummary: "",
      advocateFactIds: [],
      prosecutorFactIds: [],
      reason: "advocate_model_error:MODEL_TIMEOUT",
    }
    insertCrossExaminationMock.mockResolvedValue(notGeneratedRecord)

    const response = await POST(REQUEST, CONTEXT)

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      crossExamination: notGeneratedRecord,
    })
    expect(insertCrossExaminationMock).toHaveBeenCalledWith(admin, {
      candidate_match_id: "candidate-1",
      status: "not_generated",
      advocate_summary: "",
      prosecutor_summary: "",
      advocate_fact_ids: [],
      prosecutor_fact_ids: [],
      reason: "advocate_model_error:MODEL_TIMEOUT",
      model_id: "accounts/fireworks/models/glm-5p3-flash",
      prompt_version: "cross_examination_v1",
      schema_version: "cross_examination_schema_v1",
    })
  })

  it("does not generate or persist a cross examination for a different authenticated user", async () => {
    const otherUser = { id: "user-2", email: "other@example.test" }
    requireUserMock.mockResolvedValue(otherUser)
    createServerSupabaseClientMock.mockResolvedValue(
      makeRlsScopedCandidateQuery(otherUser.id, {
        id: "candidate-1",
        case_id: "case-1",
      }) as never
    )

    const response = await POST(REQUEST, CONTEXT)

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "NOT_FOUND",
        message: "The requested candidate was not found.",
      },
    })
    expect(createAdminClientMock).not.toHaveBeenCalled()
    expect(listCandidatesForCaseMock).not.toHaveBeenCalled()
    expect(crossExamineCandidateMock).not.toHaveBeenCalled()
    expect(insertCrossExaminationMock).not.toHaveBeenCalled()
  })
})
