import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

import type {
  CaseRow,
  ChecklistItemRow,
  QaFindingRow,
  RedTeamReviewRow,
} from "@/lib/supabase/database.types"
import type { RedTeamServiceResult } from "@/lib/inference/red-team"

vi.mock("@/lib/auth", () => ({ requireCaseOwner: vi.fn() }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }))
vi.mock("@/lib/audit", () => ({ appendCaseEvent: vi.fn() }))
vi.mock("@/lib/rate-limit", () => ({
  caseAiRateLimiter: { check: vi.fn() },
}))
vi.mock("@/lib/data/checklists", () => ({ listChecklistItems: vi.fn() }))
vi.mock("@/lib/data/qa", () => ({ listQaFindings: vi.fn() }))
vi.mock("@/lib/data/red-team", () => ({ insertRedTeamReview: vi.fn() }))
vi.mock("@/lib/inference/red-team", () => ({ runRedTeamReview: vi.fn() }))

import { requireCaseOwner } from "@/lib/auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { appendCaseEvent } from "@/lib/audit"
import { caseAiRateLimiter } from "@/lib/rate-limit"
import { listChecklistItems } from "@/lib/data/checklists"
import { listQaFindings } from "@/lib/data/qa"
import { insertRedTeamReview } from "@/lib/data/red-team"
import { runRedTeamReview } from "@/lib/inference/red-team"
import { POST } from "@/app/api/cases/[caseId]/red-team/route"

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
  template_key: "canada-study-permit-starter",
  playbook_key: "canada-study-permit-india",
  playbook_version: "1.0.0",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:00:00.000Z",
}

const ITEM: ChecklistItemRow = {
  id: "item-1",
  case_id: "case-1",
  title: "Passport bio page",
  description: "Passport identity page",
  category: "identity",
  required: true,
  status: "approved",
  sort_order: 0,
  single_package: false,
  consultant_note: null,
  approved_at: "2026-12-20T09:10:00.000Z",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:10:00.000Z",
}

const FINDING: QaFindingRow = {
  id: "qa-1",
  case_id: "case-1",
  checklist_item_id: null,
  document_id: null,
  rule_id: "rule",
  rule_version: "qa_rules_v1",
  severity: "warning",
  status: "open",
  fingerprint: "qa-1",
  title: "Expiry issue",
  description: "Expiry needs review.",
  evidence: {},
  consultant_note: null,
  resolved_by: null,
  resolved_at: null,
  created_at: "2026-12-20T09:20:00.000Z",
  updated_at: "2026-12-20T09:20:00.000Z",
}

const SERVICE_RESULT: RedTeamServiceResult = {
  status: "valid",
  advocateSummary: "The checklist records one approved passport item.",
  challengerSummary: "One QA finding about expiry remains open.",
  advocateCitationIds: ["checklist:item-1"],
  challengerCitationIds: ["qa:qa-1"],
  reason: null,
  modelId: "accounts/fireworks/models/glm-5p3-flash",
  promptVersion: "red_team_v1",
  schemaVersion: "red_team_argument_schema_v1",
  durationMs: 30,
  attempts: 2,
  usage: { promptTokens: 120, completionTokens: 40, totalTokens: 160 },
}

const REVIEW: RedTeamReviewRow = {
  id: "review-1",
  case_id: "case-1",
  status: "valid",
  advocate_summary: SERVICE_RESULT.advocateSummary,
  challenger_summary: SERVICE_RESULT.challengerSummary,
  advocate_citation_ids: ["checklist:item-1"],
  challenger_citation_ids: ["qa:qa-1"],
  reason: null,
  model_id: SERVICE_RESULT.modelId,
  prompt_version: SERVICE_RESULT.promptVersion,
  schema_version: SERVICE_RESULT.schemaVersion,
  duration_ms: 30,
  attempts: 2,
  usage: JSON.parse(JSON.stringify(SERVICE_RESULT.usage)) as RedTeamReviewRow["usage"],
  created_by: "user-1",
  generated_at: "2026-12-20T10:00:00.000Z",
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
  vi.mocked(listChecklistItems).mockResolvedValue([ITEM])
  vi.mocked(listQaFindings).mockResolvedValue([FINDING])
  vi.mocked(runRedTeamReview).mockResolvedValue(SERVICE_RESULT)
  vi.mocked(insertRedTeamReview).mockResolvedValue(REVIEW)
  vi.mocked(appendCaseEvent).mockResolvedValue(undefined)
})

describe("POST /api/cases/:id/red-team", () => {
  it("runs the role-scoped review, stores an immutable snapshot, and audits it", async () => {
    const response = await POST(
      new NextRequest("http://localhost/api/cases/case-1/red-team", {
        method: "POST",
      }),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toEqual({ review: REVIEW })
    expect(runRedTeamReview).toHaveBeenCalledWith({
      sources: expect.arrayContaining([
        expect.objectContaining({ id: "checklist:item-1" }),
        expect.objectContaining({ id: "qa:qa-1" }),
      ]),
      advocateSourceIds: ["checklist:item-1"],
      challengerSourceIds: ["qa:qa-1"],
    })
    expect(insertRedTeamReview).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({
        case_id: "case-1",
        status: "valid",
        advocate_summary: SERVICE_RESULT.advocateSummary,
        challenger_summary: SERVICE_RESULT.challengerSummary,
        advocate_citation_ids: ["checklist:item-1"],
        challenger_citation_ids: ["qa:qa-1"],
        model_id: SERVICE_RESULT.modelId,
        prompt_version: "red_team_v1",
        schema_version: "red_team_argument_schema_v1",
        created_by: "user-1",
      })
    )
    expect(appendCaseEvent).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({
        eventType: "red_team_completed",
        payload: expect.objectContaining({
          reviewId: "review-1",
          status: "valid",
        }),
      })
    )
  })

  it("requires at least one checklist item or QA finding", async () => {
    vi.mocked(listChecklistItems).mockResolvedValue([])
    vi.mocked(listQaFindings).mockResolvedValue([])
    const response = await POST(
      new NextRequest("http://localhost/api/cases/case-1/red-team", {
        method: "POST",
      }),
      { params: Promise.resolve({ caseId: "case-1" }) }
    )

    expect(response.status).toBe(400)
    expect(runRedTeamReview).not.toHaveBeenCalled()
    expect(insertRedTeamReview).not.toHaveBeenCalled()
  })
})
