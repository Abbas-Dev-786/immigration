import { describe, expect, it } from "vitest"

import { buildAiTelemetry } from "@/lib/telemetry/build"
import type {
  CaseQuestionRow,
  IntakeFollowUpRoundRow,
  IntakeSessionRow,
  ProcessingRunRow,
  QaFindingRow,
  RedTeamReviewRow,
} from "@/lib/types"

const MODEL = "accounts/fireworks/models/glm-5p3-flash"

function run(
  id: string,
  createdAt: string,
  overrides: Partial<ProcessingRunRow> = {}
): ProcessingRunRow {
  return {
    id,
    case_id: "case-1",
    model_id: MODEL,
    prompt_version: "extract_v4",
    schema_version: "extraction_schema_v2",
    normalization_version: "norm_v1",
    ranking_version: "ranking_v1",
    concurrency_limit: 4,
    mode: "concurrent",
    status: "completed",
    started_at: createdAt,
    completed_at: createdAt,
    duration_ms: 5000,
    metadata: {},
    created_at: createdAt,
    ...overrides,
  }
}

const RUNS: ProcessingRunRow[] = [
  run("run-1", "2026-12-20T09:00:00.000Z", {
    metadata: {
      usage: { promptTokens: 500, completionTokens: 100, totalTokens: 600 },
      perDocument: [
        { documentId: "doc-1", attempts: 1 },
        { documentId: "doc-2", attempts: 3 },
      ],
      counts: { documentsCompleted: 2, documentsFailed: 0, conflicts: 1 },
      errors: [],
    },
  }),
  run("run-2", "2026-12-20T10:00:00.000Z", {
    status: "partial",
    mode: "sequential",
    concurrency_limit: 2,
    duration_ms: 2000,
    metadata: {
      usage: null,
      perDocument: [{ documentId: "doc-3", attempts: 0 }],
      errors: ["qa:MODEL_TIMEOUT"],
    },
  }),
]

function finding(
  id: string,
  status: QaFindingRow["status"],
  severity: QaFindingRow["severity"]
): QaFindingRow {
  return {
    id,
    case_id: "case-1",
    checklist_item_id: null,
    document_id: null,
    rule_id: "rule",
    rule_version: "qa_rules_v1",
    severity,
    status,
    fingerprint: id,
    title: id,
    description: id,
    evidence: {},
    consultant_note: null,
    resolved_by: null,
    resolved_at: null,
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:00:00.000Z",
  }
}

const SESSION: IntakeSessionRow = {
  id: "session-1",
  case_id: "case-1",
  playbook_key: "canada-study-permit-india",
  playbook_version: "1.0.0",
  token_hash: "a".repeat(64),
  status: "completed",
  expires_at: "2026-12-27T09:00:00.000Z",
  revoked_at: null,
  completed_at: "2026-12-20T09:30:00.000Z",
  summary: null,
  summary_status: "valid",
  summary_cited_keys: ["full_name", "available_funds"],
  summary_reason: null,
  created_by: "user-1",
  last_used_at: null,
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:30:00.000Z",
}

function question(
  id: string,
  status: CaseQuestionRow["status"]
): CaseQuestionRow {
  return {
    id,
    case_id: "case-1",
    question: "Question?",
    status,
    answer: status === "answered" ? "Answer." : null,
    citations: [],
    reason: null,
    model_id: MODEL,
    prompt_version: "case_qa_v1",
    schema_version: "case_answer_schema_v1",
    duration_ms: 20,
    attempts: 1,
    usage: null,
    created_by: "user-1",
    created_at: "2026-12-20T10:00:00.000Z",
  }
}

const FOLLOW_UP: IntakeFollowUpRoundRow = {
  id: "follow-up-1",
  case_id: "case-1",
  intake_session_id: "session-1",
  status: "valid",
  follow_ups: [],
  cited_question_keys: ["available_funds"],
  reason: null,
  model_id: MODEL,
  prompt_version: "intake_follow_up_v1",
  schema_version: "intake_follow_up_schema_v1",
  duration_ms: 20,
  attempts: 1,
  usage: null,
  created_by: "user-1",
  created_at: "2026-12-20T10:00:00.000Z",
}

const RED_TEAM: RedTeamReviewRow = {
  id: "red-team-1",
  case_id: "case-1",
  status: "valid",
  advocate_summary: "Support.",
  challenger_summary: "Challenge.",
  advocate_citation_ids: ["checklist:item-1"],
  challenger_citation_ids: ["qa:finding-1"],
  reason: null,
  model_id: MODEL,
  prompt_version: "red_team_v1",
  schema_version: "red_team_argument_schema_v1",
  duration_ms: 20,
  attempts: 1,
  usage: null,
  created_by: "user-1",
  generated_at: "2026-12-20T10:00:00.000Z",
}

function build(configuredModelId = MODEL) {
  return buildAiTelemetry({
    configuredModelId,
    runs: RUNS,
    events: [
      {
        id: "e1",
        source: "case",
        eventType: "qa_completed",
        actorEmail: null,
        payload: {},
        createdAt: "2026-12-20T09:00:00.000Z",
      },
      {
        id: "e2",
        source: "case",
        eventType: "case_question_answered",
        actorEmail: "consultant@example.test",
        payload: {},
        createdAt: "2026-12-20T10:00:00.000Z",
      },
    ],
    qaFindings: [
      finding("f1", "open", "critical"),
      finding("f2", "resolved", "warning"),
      finding("f3", "dismissed", "info"),
      finding("f4", "resolved", "warning"),
    ],
    intake: { session: SESSION, answerCount: 3 },
    artifacts: {
      caseQuestions: [
        question("q1", "answered"),
        question("q2", "insufficient_evidence"),
        question("q3", "rejected"),
      ],
      followUpRounds: [FOLLOW_UP],
      redTeamReviews: [RED_TEAM],
    },
  })
}

describe("buildAiTelemetry", () => {
  it("aggregates runs, usage, retries, QA resolution, intake, and AI artifacts", () => {
    const telemetry = build()

    expect(telemetry.latestRun).toMatchObject({
      id: "run-2",
      status: "partial",
      mode: "sequential",
      concurrencyLimit: 2,
    })
    expect(telemetry.runCounts).toEqual({
      total: 2,
      completed: 1,
      partial: 1,
      failed: 0,
      running: 0,
    })
    expect(telemetry.tokens).toEqual({
      promptTokens: 500,
      completionTokens: 100,
      totalTokens: 600,
    })
    expect(telemetry.totalAttempts).toBe(4)
    expect(telemetry.retryCount).toBe(2)
    expect(telemetry.averageDurationMs).toBe(3500)
    expect(telemetry.concurrency).toEqual({ limit: 2, mode: "sequential" })
    expect(telemetry.qa).toEqual({
      total: 4,
      open: 1,
      resolved: 2,
      dismissed: 1,
      criticalOpen: 1,
    })
    expect(telemetry.intake).toEqual({
      status: "valid",
      reason: null,
      answerCount: 3,
      citedQuestionCount: 2,
    })
    expect(telemetry.artifacts).toMatchObject({
      caseQuestions: 3,
      caseQuestionsAnswered: 1,
      caseQuestionsInsufficient: 1,
      caseQuestionsFailed: 1,
      followUpRounds: 1,
      followUpRoundsValid: 1,
      redTeamReviews: 1,
      redTeamReviewsValid: 1,
    })
    expect(telemetry.activity).toMatchObject({
      qaRuns: 1,
      questionsAsked: 1,
    })
    expect(telemetry.guardrails.every((guardrail) => guardrail.status === "active")).toBe(true)
  })

  it("flags a model mismatch instead of silently treating it as aligned", () => {
    const telemetry = build("accounts/fireworks/models/different-model")
    const pinned = telemetry.guardrails.find(
      (guardrail) => guardrail.id === "pinned_model"
    )
    expect(pinned?.status).toBe("review")
    expect(pinned?.detail).toContain("verify before relying")
  })
})
