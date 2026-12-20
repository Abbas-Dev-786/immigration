// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { AiTrustPanel } from "@/components/trust/ai-trust-panel"
import { buildAiTelemetry } from "@/lib/telemetry/build"
import type { AiTelemetry } from "@/lib/telemetry/types"

const MODEL = "accounts/fireworks/models/glm-5p3-flash"

const TELEMETRY: AiTelemetry = buildAiTelemetry({
  configuredModelId: MODEL,
  runs: [
    {
      id: "run-1",
      case_id: "case-1",
      model_id: MODEL,
      prompt_version: "extract_v4",
      schema_version: "extraction_schema_v2",
      normalization_version: "norm_v1",
      ranking_version: "ranking_v1",
      concurrency_limit: 4,
      mode: "concurrent",
      status: "completed",
      started_at: "2026-12-20T09:00:00.000Z",
      completed_at: "2026-12-20T09:00:05.000Z",
      duration_ms: 5000,
      metadata: {
        usage: { promptTokens: 500, completionTokens: 100, totalTokens: 600 },
        perDocument: [{ documentId: "doc-1", attempts: 3 }],
        counts: { documentsCompleted: 1, documentsFailed: 0, conflicts: 1 },
      },
      created_at: "2026-12-20T09:00:00.000Z",
    },
  ],
  events: [
    {
      id: "e1",
      source: "case",
      eventType: "qa_completed",
      actorEmail: null,
      payload: {},
      createdAt: "2026-12-20T09:00:00.000Z",
    },
  ],
  qaFindings: [
    {
      id: "f1",
      case_id: "case-1",
      checklist_item_id: null,
      document_id: null,
      rule_id: "rule",
      rule_version: "qa_rules_v1",
      severity: "warning",
      status: "resolved",
      fingerprint: "f1",
      title: "Finding",
      description: "Finding",
      evidence: {},
      consultant_note: null,
      resolved_by: null,
      resolved_at: null,
      created_at: "2026-12-20T09:00:00.000Z",
      updated_at: "2026-12-20T09:00:00.000Z",
    },
    {
      id: "f2",
      case_id: "case-1",
      checklist_item_id: null,
      document_id: null,
      rule_id: "rule",
      rule_version: "qa_rules_v1",
      severity: "critical",
      status: "open",
      fingerprint: "f2",
      title: "Open finding",
      description: "Open finding",
      evidence: {},
      consultant_note: null,
      resolved_by: null,
      resolved_at: null,
      created_at: "2026-12-20T09:00:00.000Z",
      updated_at: "2026-12-20T09:00:00.000Z",
    },
  ],
  intake: {
    session: {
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
      summary_cited_keys: ["full_name"],
      summary_reason: null,
      created_by: "user-1",
      last_used_at: null,
      created_at: "2026-12-20T09:00:00.000Z",
      updated_at: "2026-12-20T09:30:00.000Z",
    },
    answerCount: 2,
  },
  artifacts: { caseQuestions: [], followUpRounds: [], redTeamReviews: [] },
})

afterEach(() => cleanup())

describe("AiTrustPanel", () => {
  it("shows model, run telemetry, guardrails, QA resolution, and intake status", () => {
    render(<AiTrustPanel telemetry={TELEMETRY} />)

    expect(screen.getByText("AI trust & telemetry")).toBeVisible()
    expect(screen.getAllByText("glm-5p3-flash").length).toBeGreaterThan(0)
    expect(screen.getAllByText("600").length).toBeGreaterThan(0)
    expect(screen.getByText("3 attempts")).toBeVisible()
    expect(screen.getAllByText(/2 retries/).length).toBeGreaterThan(0)
    expect(screen.getByText("Guardrails")).toBeVisible()
    expect(screen.getByText("5 of 5 active")).toBeVisible()
    expect(screen.getByText("1 of 2 reviewed")).toBeVisible()
    expect(screen.getByText("Valid, citation-checked brief")).toBeVisible()
    expect(screen.getByText("Run history (1)")).toBeVisible()
    expect(screen.getByText(/not legal sufficiency/i)).toBeVisible()
  })
})
