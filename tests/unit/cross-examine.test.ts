import { beforeEach, describe, expect, it, vi } from "vitest";

const chatJsonMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/inference/fireworks", () => ({
  chatJson: chatJsonMock,
}));

import type { CrossExaminationInput } from "@/lib/inference/cross-examine";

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
  };
}

function validModelResult(summary: string, factId: string) {
  return { json: { summary, fact_ids: [factId] }, rawContent: "{}" };
}

function mockSuccessfulCalls() {
  chatJsonMock
    .mockImplementationOnce(async ({ messages }) => {
      if (String(messages[0]?.content).includes("Advocate")) {
        return validModelResult("same person likely", "f1");
      }
      return validModelResult("different person likely", "f2");
    })
    .mockImplementationOnce(async ({ messages }) => {
      if (String(messages[0]?.content).includes("Advocate")) {
        return validModelResult("same person likely", "f1");
      }
      return validModelResult("different person likely", "f2");
    });
}

describe("crossExamineCandidate", () => {
  beforeEach(() => {
    chatJsonMock.mockReset();
  });

  it("returns both arguments when both model calls succeed", async () => {
    mockSuccessfulCalls();
    const { crossExamineCandidate } = await import("@/lib/inference/cross-examine");

    const result = await crossExamineCandidate(input());

    expect(result).toEqual({
      status: "valid",
      advocateSummary: "same person likely",
      prosecutorSummary: "different person likely",
      advocateFactIds: ["f1"],
      prosecutorFactIds: ["f2"],
      reason: null,
    });
    expect(chatJsonMock).toHaveBeenCalledTimes(2);
  });

  it("sends parallel role-specific grounded prompts", async () => {
    mockSuccessfulCalls();
    const { crossExamineCandidate } = await import("@/lib/inference/cross-examine");

    await crossExamineCandidate(input());

    const requests = chatJsonMock.mock.calls.map(([request]) => request);
    expect(requests.map((request) => request.messages[0]?.content)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Advocate Agent"),
        expect.stringContaining("Prosecutor Agent"),
      ]),
    );

    for (const request of requests) {
      const userContent = String(request.messages[1]?.content);
      expect(userContent).toContain("candidate_id");
      expect(userContent).toContain("c1");
      expect(userContent).toContain("D1");
      expect(userContent).toContain("D7");
      expect(userContent).toContain("match_ranking_score");
      expect(userContent).toContain("50");
      expect(userContent).toContain("attribute_type");
      expect(userContent).toContain("name");
      expect(userContent).toContain("dob");
      expect(userContent).toContain("Never invent facts or fact IDs.");
      expect(request.schemaName).toBe("cross_examination_schema_v1");
      expect(request.maxTokens).toBe(512);
    }

    const advocateRequest = requests.find((request) =>
      String(request.messages[0]?.content).includes("Advocate Agent"),
    );
    const prosecutorRequest = requests.find((request) =>
      String(request.messages[0]?.content).includes("Prosecutor Agent"),
    );
    expect(String(advocateRequest?.messages[1]?.content)).toContain("allowed_fact_ids: [\"f1\"]");
    expect(String(prosecutorRequest?.messages[1]?.content)).toContain("allowed_fact_ids: [\"f2\"]");
  });

  it("rejects each result when a role cites evidence outside its group", async () => {
    const { crossExamineCandidate } = await import("@/lib/inference/cross-examine");

    chatJsonMock
      .mockResolvedValueOnce(validModelResult("same person likely", "f2"))
      .mockResolvedValueOnce(validModelResult("different person likely", "f2"));
    expect(await crossExamineCandidate(input())).toMatchObject({
      status: "rejected",
      reason: "advocate_fact_out_of_group",
    });

    chatJsonMock
      .mockResolvedValueOnce(validModelResult("same person likely", "f1"))
      .mockResolvedValueOnce(validModelResult("different person likely", "f1"));
    expect(await crossExamineCandidate(input())).toMatchObject({
      status: "rejected",
      reason: "prosecutor_fact_out_of_group",
    });
  });

  it("returns not_generated without throwing when one model call fails", async () => {
    chatJsonMock
      .mockResolvedValueOnce(validModelResult("same person likely", "f1"))
      .mockRejectedValueOnce(new Error("network unavailable"));

    const { crossExamineCandidate } = await import("@/lib/inference/cross-examine");

    const result = await crossExamineCandidate(input());

    expect(result).toEqual({
      status: "not_generated",
      advocateSummary: null,
      prosecutorSummary: null,
      advocateFactIds: [],
      prosecutorFactIds: [],
      reason: "prosecutor_model_error:UNKNOWN",
    });
  });
});
