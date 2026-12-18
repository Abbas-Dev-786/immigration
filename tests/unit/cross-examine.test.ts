import { beforeEach, describe, expect, it, vi } from "vitest"

const chatJsonMock = vi.hoisted(() => vi.fn())

vi.mock("@/lib/inference/fireworks", () => ({
  chatJson: chatJsonMock,
}))

import type { CrossExaminationInput } from "@/lib/inference/cross-examine"

function input(): CrossExaminationInput {
  return {
    candidateId: "c1",
    mentionA: { document: "D1", role: "primary", displayName: "Maryam" },
    mentionB: { document: "D7", role: "primary", displayName: "Mariam" },
    ranking: { score: 50, label: "mixed", coverage: 0.5, conflicts: 3 },
    evidence: [
      {
        attributeType: "name",
        comparisonStatus: "agree",
        comparisonMethod: "token",
        details: {},
        factA: {
          id: "f1",
          attributeType: "name",
          rawValue: "Maryam",
          sourceQuote: "Maryam",
          sourcePage: 1,
        },
        factB: null,
      },
      {
        attributeType: "dob",
        comparisonStatus: "conflict",
        comparisonMethod: "date",
        details: {},
        factA: {
          id: "f2",
          attributeType: "dob",
          rawValue: "1990",
          sourceQuote: "1990",
          sourcePage: 1,
        },
        factB: null,
      },
    ],
  }
}

function inputWithAllComparisonGroups(): CrossExaminationInput {
  const base = input()
  const extraStatuses = [
    { status: "possible_equivalent", factId: "f3" },
    { status: "missing", factId: "f4" },
    { status: "not_comparable", factId: "f5" },
  ] as const

  return {
    ...base,
    evidence: [
      ...base.evidence,
      ...extraStatuses.map(({ status, factId }) => ({
        attributeType: status,
        comparisonStatus: status,
        comparisonMethod: "deterministic",
        details: {},
        factA: {
          id: factId,
          attributeType: status,
          rawValue: status,
          sourceQuote: status,
          sourcePage: 1,
        },
        factB: null,
      })),
    ],
  }
}

function validModelResult(summary: string, factId: string) {
  return { json: { summary, fact_ids: [factId] }, rawContent: "{}" }
}

function mockSuccessfulCalls() {
  chatJsonMock.mockImplementation(async ({ messages }) => {
    if (String(messages[0]?.content).includes("Advocate")) {
      return validModelResult("same person likely", "f1")
    }
    return validModelResult("different person likely", "f2")
  })
}

type PromptPayload = {
  candidate_id: string
  mention_a: { document: string }
  mention_b: { document: string }
  ranking: { match_ranking_score: number }
  groups: { state: string }[]
  allowed_fact_ids: string[]
}

function payloadFromRequest(request: {
  messages: { content?: unknown }[]
}): PromptPayload {
  const userContent = String(request.messages[1]?.content)
  const payloadStart = userContent.indexOf('{\n  "role"')
  expect(payloadStart).toBeGreaterThan(-1)
  return JSON.parse(userContent.slice(payloadStart)) as PromptPayload
}

describe("crossExamineCandidate", () => {
  beforeEach(() => {
    chatJsonMock.mockReset()
  })

  it("returns both arguments when both model calls succeed", async () => {
    mockSuccessfulCalls()
    const { crossExamineCandidate } =
      await import("@/lib/inference/cross-examine")

    const result = await crossExamineCandidate(input())

    expect(result).toEqual({
      status: "valid",
      advocateSummary: "same person likely",
      prosecutorSummary: "different person likely",
      advocateFactIds: ["f1"],
      prosecutorFactIds: ["f2"],
      reason: null,
    })
    expect(chatJsonMock).toHaveBeenCalledTimes(2)
  })

  it("sends each agent only its admissible evidence groups", async () => {
    mockSuccessfulCalls()
    const { crossExamineCandidate } =
      await import("@/lib/inference/cross-examine")

    await crossExamineCandidate(inputWithAllComparisonGroups())

    const requests = chatJsonMock.mock.calls.map(([request]) => request)
    expect(requests.map((request) => request.messages[0]?.content)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Advocate Agent"),
        expect.stringContaining("Prosecutor Agent"),
      ])
    )

    const advocateRequest = requests.find((request) =>
      String(request.messages[0]?.content).includes("Advocate Agent")
    )
    const prosecutorRequest = requests.find((request) =>
      String(request.messages[0]?.content).includes("Prosecutor Agent")
    )
    expect(advocateRequest).toBeDefined()
    expect(prosecutorRequest).toBeDefined()

    for (const request of requests) {
      const userContent = String(request.messages[1]?.content)
      const payload = payloadFromRequest(request)
      expect(userContent).toContain("Never invent facts or fact IDs.")
      expect(payload.candidate_id).toBe("c1")
      expect(payload.mention_a.document).toBe("D1")
      expect(payload.mention_b.document).toBe("D7")
      expect(payload.ranking.match_ranking_score).toBe(50)
      expect(request.schemaName).toBe("cross_examination_schema_v1")
      expect(request.maxTokens).toBe(512)
    }

    const advocatePayload = payloadFromRequest(advocateRequest!)
    const prosecutorPayload = payloadFromRequest(prosecutorRequest!)
    expect(advocatePayload.groups.map((group) => group.state)).toEqual([
      "agree",
      "possible_equivalent",
    ])
    expect(prosecutorPayload.groups.map((group) => group.state)).toEqual([
      "conflict",
      "missing",
      "not_comparable",
    ])
    expect(advocatePayload.allowed_fact_ids).toEqual(["f1", "f3"])
    expect(prosecutorPayload.allowed_fact_ids).toEqual(["f2", "f4", "f5"])
    expect(String(advocateRequest?.messages[1]?.content)).toContain(
      'allowed_fact_ids: ["f1","f3"]'
    )
    expect(String(prosecutorRequest?.messages[1]?.content)).toContain(
      'allowed_fact_ids: ["f2","f4","f5"]'
    )
  })

  it("does not call the model when a role has no admissible evidence", async () => {
    const withAllGroups = inputWithAllComparisonGroups()
    const withoutProsecutorEvidence = {
      ...withAllGroups,
      evidence: withAllGroups.evidence.filter(
        (item) =>
          item.comparisonStatus === "agree" ||
          item.comparisonStatus === "possible_equivalent"
      ),
    }

    const { crossExamineCandidate } =
      await import("@/lib/inference/cross-examine")

    const result = await crossExamineCandidate(withoutProsecutorEvidence)

    expect(result).toEqual({
      status: "not_generated",
      advocateSummary: null,
      prosecutorSummary: null,
      advocateFactIds: [],
      prosecutorFactIds: [],
      reason: "prosecutor_no_admissible_facts",
    })
    expect(chatJsonMock).not.toHaveBeenCalled()
  })

  it("rejects each result when a role cites evidence outside its group", async () => {
    const { crossExamineCandidate } =
      await import("@/lib/inference/cross-examine")

    chatJsonMock
      .mockResolvedValueOnce(validModelResult("same person likely", "f2"))
      .mockResolvedValueOnce(validModelResult("different person likely", "f2"))
    expect(await crossExamineCandidate(input())).toMatchObject({
      status: "rejected",
      reason: "advocate_fact_out_of_group",
    })

    chatJsonMock
      .mockResolvedValueOnce(validModelResult("same person likely", "f1"))
      .mockResolvedValueOnce(validModelResult("different person likely", "f1"))
    expect(await crossExamineCandidate(input())).toMatchObject({
      status: "rejected",
      reason: "prosecutor_fact_out_of_group",
    })
  })

  it("returns not_generated without throwing when one model call fails", async () => {
    chatJsonMock
      .mockResolvedValueOnce(validModelResult("same person likely", "f1"))
      .mockRejectedValueOnce(new Error("network unavailable"))

    const { crossExamineCandidate } =
      await import("@/lib/inference/cross-examine")

    const result = await crossExamineCandidate(input())

    expect(result).toEqual({
      status: "not_generated",
      advocateSummary: null,
      prosecutorSummary: null,
      advocateFactIds: [],
      prosecutorFactIds: [],
      reason: "prosecutor_model_error:UNKNOWN",
    })
  })
})
