import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppError } from "@/lib/errors"
import type { RedTeamSource } from "@/lib/red-team/context"

vi.mock("@/lib/inference/fireworks", () => ({ chatJson: vi.fn() }))

import { chatJson } from "@/lib/inference/fireworks"
import { runRedTeamReview } from "@/lib/inference/red-team"
import type { ChatJsonRequest } from "@/lib/inference/types"

const chatJsonMock = vi.mocked(chatJson)

const SOURCES: RedTeamSource[] = [
  {
    id: "checklist:item-1",
    kind: "checklist_item",
    label: "Checklist — Passport bio page",
    excerpt: "Status: approved.",
  },
  {
    id: "qa:qa-1",
    kind: "qa_finding",
    label: "QA — Expiry issue",
    excerpt: "Severity: warning. Status: open.",
  },
]

function modelResult(
  json: unknown,
  overrides: Record<string, unknown> = {}
) {
  return {
    json,
    rawContent: JSON.stringify(json),
    finishReason: "stop",
    usage: { promptTokens: 60, completionTokens: 20, totalTokens: 80 },
    providerRequestId: "req-1",
    durationMs: 15,
    attempts: 1,
    ...overrides,
  }
}

function roleFrom(request: ChatJsonRequest): "advocate" | "challenger" {
  return JSON.stringify(request.messages[0]).includes("Advocate")
    ? "advocate"
    : "challenger"
}

beforeEach(() => vi.clearAllMocks())

describe("runRedTeamReview", () => {
  it("runs both roles with role-scoped citations and aggregates telemetry", async () => {
    chatJsonMock.mockImplementation(async (request) =>
      roleFrom(request) === "advocate"
        ? modelResult({
            summary: "The checklist records one approved passport item.",
            citation_ids: ["checklist:item-1"],
          })
        : modelResult({
            summary: "One QA finding about expiry remains open.",
            citation_ids: ["qa:qa-1"],
          })
    )

    const result = await runRedTeamReview({
      sources: SOURCES,
      advocateSourceIds: ["checklist:item-1"],
      challengerSourceIds: ["qa:qa-1"],
    })

    expect(chatJsonMock).toHaveBeenCalledTimes(2)
    expect(result).toMatchObject({
      status: "valid",
      advocateSummary: "The checklist records one approved passport item.",
      challengerSummary: "One QA finding about expiry remains open.",
      advocateCitationIds: ["checklist:item-1"],
      challengerCitationIds: ["qa:qa-1"],
      reason: null,
      promptVersion: "red_team_v1",
      schemaVersion: "red_team_argument_schema_v1",
      attempts: 2,
      durationMs: 30,
      usage: { promptTokens: 120, completionTokens: 40, totalTokens: 160 },
    })
  })

  it("uses a deterministic no-support summary when one side has no sources", async () => {
    chatJsonMock.mockResolvedValue(
      modelResult({
        summary: "One QA finding about expiry remains open.",
        citation_ids: ["qa:qa-1"],
      })
    )

    const result = await runRedTeamReview({
      sources: SOURCES,
      advocateSourceIds: [],
      challengerSourceIds: ["qa:qa-1"],
    })

    expect(chatJsonMock).toHaveBeenCalledTimes(1)
    expect(result.status).toBe("valid")
    expect(result.advocateSummary).toContain(
      "No approved or received checklist items"
    )
    expect(result.advocateCitationIds).toEqual([])
    expect(result.challengerCitationIds).toEqual(["qa:qa-1"])
  })

  it("retries once for unsupported citations before rejecting", async () => {
    chatJsonMock
      .mockResolvedValueOnce(
        modelResult({
          summary: "Unsupported claim.",
          citation_ids: ["checklist:invented"],
        })
      )
      .mockResolvedValueOnce(
        modelResult(
          {
            summary: "The checklist records one approved passport item.",
            citation_ids: ["checklist:item-1"],
          },
          { attempts: 2, durationMs: 25 }
        )
      )

    const result = await runRedTeamReview({
      sources: SOURCES,
      advocateSourceIds: ["checklist:item-1"],
      challengerSourceIds: [],
    })

    expect(chatJsonMock).toHaveBeenCalledTimes(2)
    expect(result.status).toBe("valid")
    expect(result.attempts).toBe(3)
    expect(result.durationMs).toBe(40)
    expect(JSON.stringify(chatJsonMock.mock.calls[1]?.[0]?.messages)).toContain(
      "unknown_citation"
    )
  })

  it("rejects after two corrective retries still cite unsupported sources", async () => {
    chatJsonMock.mockResolvedValue(
      modelResult({
        summary: "Unsupported claim.",
        citation_ids: ["checklist:invented"],
      })
    )

    const result = await runRedTeamReview({
      sources: SOURCES,
      advocateSourceIds: ["checklist:item-1"],
      challengerSourceIds: [],
    })

    expect(chatJsonMock).toHaveBeenCalledTimes(3)
    expect(result.status).toBe("rejected")
    expect(result.reason).toContain("advocate_rejected:unknown_citation")
    expect(result.advocateSummary).toBe("")
  })

  it("returns not_generated with no AI arguments when a role call fails", async () => {
    chatJsonMock.mockRejectedValue(new AppError("MODEL_TIMEOUT"))
    const result = await runRedTeamReview({
      sources: SOURCES,
      advocateSourceIds: ["checklist:item-1"],
      challengerSourceIds: ["qa:qa-1"],
    })

    expect(result.status).toBe("not_generated")
    expect(result.advocateSummary).toBe("")
    expect(result.challengerSummary).toBe("")
    expect(result.advocateCitationIds).toEqual([])
    expect(result.challengerCitationIds).toEqual([])
    expect(result.reason).toContain("MODEL_TIMEOUT")
  })
})
