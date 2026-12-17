import { afterEach, describe, expect, it, vi } from "vitest";

import { explainCandidate, type CandidateExplanationInput } from "@/lib/inference/explain";

const INPUT: CandidateExplanationInput = {
  candidateId: "candidate-1",
  mentionA: { document: "D1-passport-extract.pdf", role: "passport holder", displayName: "MARYAM RAHIMI" },
  mentionB: { document: "D2-birth-certificate.pdf", role: "subject", displayName: "مریم رحیمی" },
  ranking: { score: 81.3, label: "high_support_needs_review", coverage: 0.75, conflicts: 0 },
  evidence: [
    {
      attributeType: "name",
      comparisonStatus: "possible_equivalent",
      comparisonMethod: "name_transliteration",
      details: { reason: "tokens match after transliteration" },
      factA: { id: "a-name", attributeType: "name", rawValue: "MARYAM RAHIMI", sourceQuote: "Given names: MARYAM", sourcePage: 1 },
      factB: { id: "b-name", attributeType: "name", rawValue: "مریم رحیمی", sourceQuote: "نام: مریم رحیمی", sourcePage: 1 },
    },
    {
      attributeType: "dob",
      comparisonStatus: "agree",
      comparisonMethod: "date_calendar_converted",
      details: { reason: "dates agree after calendar conversion" },
      factA: { id: "a-dob", attributeType: "dob", rawValue: "21 MAR 1990", sourceQuote: "Date of birth: 21 MAR 1990", sourcePage: 1 },
      factB: { id: "b-dob", attributeType: "dob", rawValue: "۱ فروردین ۱۳۶۹", sourceQuote: "تاریخ تولد: ۱ فروردین ۱۳۶۹", sourcePage: 1 },
    },
  ],
};

function explanationContent(
  overrides: Partial<{
    summary: string;
    supporting_fact_ids: string[];
    conflicting_fact_ids: string[];
    unresolved_questions: string[];
    explanation: string;
  }> = {},
): string {
  return JSON.stringify({
    summary: "Names may be equivalent after transliteration.",
    supporting_fact_ids: ["a-name", "b-name"],
    conflicting_fact_ids: [],
    unresolved_questions: [],
    explanation: "The name facts agree after transliteration; the dates of birth agree after conversion.",
    ...overrides,
  });
}

function completion(content: string): Response {
  return new Response(
    JSON.stringify({
      id: "req_test",
      choices: [{ message: { content }, finish_reason: "stop" }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

type FetchMock = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

function installFetchMock() {
  const fetchMock = vi.fn<FetchMock>();
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("explainCandidate (grounded, with corrective retry)", () => {
  it("returns a valid grounded explanation on the first attempt", async () => {
    const fetchMock = installFetchMock();
    fetchMock.mockResolvedValueOnce(completion(explanationContent()));

    const result = await explainCandidate(INPUT);

    expect(result.status).toBe("valid");
    expect(result.text).toContain("Names may be equivalent after transliteration.");
    expect(result.text).not.toContain("Open questions");
    expect(result.factIds).toEqual(["a-name", "b-name"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries once with a correction when the model cites an unknown fact ID", async () => {
    const fetchMock = installFetchMock();
    fetchMock
      .mockResolvedValueOnce(completion(explanationContent({ supporting_fact_ids: ["a-name", "ghost-id"] })))
      .mockResolvedValueOnce(completion(explanationContent()));

    const result = await explainCandidate(INPUT);

    expect(result.status).toBe("valid");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body ?? "{}")) as {
      messages: Array<{ role: string; content: unknown }>;
    };
    expect(secondBody.messages).toHaveLength(4);
    expect(secondBody.messages[2]?.role).toBe("assistant");
    expect(JSON.stringify(secondBody.messages[3])).toContain("unknown_fact_id");
  });

  it("returns rejected when the corrected answer is still ungrounded", async () => {
    const fetchMock = installFetchMock();
    fetchMock
      .mockResolvedValueOnce(completion(explanationContent({ conflicting_fact_ids: ["a-dob"] })))
      .mockResolvedValueOnce(completion(explanationContent({ conflicting_fact_ids: ["a-dob"] })));

    const result = await explainCandidate(INPUT);

    expect(result).toMatchObject({
      status: "rejected",
      text: null,
      factIds: [],
      reason: "conflicting_fact_out_of_group",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns not_generated (without throwing) when the model call fails", async () => {
    const fetchMock = installFetchMock();
    fetchMock.mockResolvedValueOnce(new Response("bad request", { status: 400 }));

    const result = await explainCandidate(INPUT);

    expect(result.status).toBe("not_generated");
    expect(result.text).toBeNull();
    expect(result.reason).toBe("MODEL_SERVER_ERROR");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
