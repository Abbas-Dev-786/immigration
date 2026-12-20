import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppError } from "@/lib/errors"
import type { CaseCitation } from "@/lib/ask/types"

vi.mock("@/lib/inference/fireworks", () => ({ chatJson: vi.fn() }))

import { chatJson } from "@/lib/inference/fireworks"
import { answerCaseQuestion } from "@/lib/inference/ask-case"

const chatJsonMock = vi.mocked(chatJson)

const SOURCES: CaseCitation[] = [
  {
    id: "intake:full_name",
    kind: "intake_answer",
    label: "Client intake — Full legal name",
    excerpt: "Asha Verma",
  },
  {
    id: "fact:fact-1",
    kind: "document_fact",
    label: "passport.pdf — Full name",
    excerpt: "Extracted value: MARYAM RAHIMI",
  },
]

function modelResult(json: unknown, overrides: Record<string, unknown> = {}) {
  return {
    json,
    rawContent: JSON.stringify(json),
    finishReason: "stop",
    usage: { promptTokens: 100, completionTokens: 20, totalTokens: 120 },
    providerRequestId: "req-1",
    durationMs: 20,
    attempts: 1,
    ...overrides,
  }
}

beforeEach(() => vi.clearAllMocks())

describe("answerCaseQuestion", () => {
  it("returns a validated answer with source snapshots", async () => {
    chatJsonMock.mockResolvedValue(
      modelResult({
        status: "answered",
        answer: "The client stated Asha Verma; the passport shows MARYAM RAHIMI.",
        citation_ids: ["intake:full_name", "fact:fact-1"],
      })
    )

    const result = await answerCaseQuestion({
      question: "Do the name sources agree?",
      sources: SOURCES,
    })

    expect(result).toMatchObject({
      status: "answered",
      answer: "The client stated Asha Verma; the passport shows MARYAM RAHIMI.",
      reason: null,
      promptVersion: "case_qa_v1",
      schemaVersion: "case_answer_schema_v1",
      attempts: 1,
    })
    expect(result.citations.map((citation) => citation.id)).toEqual([
      "intake:full_name",
      "fact:fact-1",
    ])
    const request = chatJsonMock.mock.calls[0]?.[0]
    expect(request?.schemaName).toBe("case_answer_schema_v1")
    expect(JSON.stringify(request?.messages)).toContain("intake:full_name")
  })

  it("retries once when a citation is unsupported and aggregates attempts", async () => {
    chatJsonMock
      .mockResolvedValueOnce(
        modelResult(
          {
            status: "answered",
            answer: "A guess.",
            citation_ids: ["fact:invented"],
          },
          { attempts: 2, durationMs: 30, usage: { promptTokens: 90, completionTokens: 10, totalTokens: 100 } }
        )
      )
      .mockResolvedValueOnce(
        modelResult(
          {
            status: "insufficient_evidence",
            answer: "The supplied sources do not contain that detail.",
            citation_ids: [],
          },
          { attempts: 1, durationMs: 15, usage: { promptTokens: 70, completionTokens: 8, totalTokens: 78 } }
        )
      )

    const result = await answerCaseQuestion({
      question: "What is the applicant's salary?",
      sources: SOURCES,
    })

    expect(chatJsonMock).toHaveBeenCalledTimes(2)
    expect(result).toMatchObject({
      status: "insufficient_evidence",
      reason: null,
      attempts: 3,
      durationMs: 45,
      usage: { promptTokens: 160, completionTokens: 18, totalTokens: 178 },
    })
    expect(JSON.stringify(chatJsonMock.mock.calls[1]?.[0]?.messages)).toContain(
      "unknown_citation"
    )
  })

  it("rejects an answer that remains invalid after retry", async () => {
    chatJsonMock.mockResolvedValue(
      modelResult({
        status: "answered",
        answer: "Unsupported answer.",
        citation_ids: ["fact:invented"],
      })
    )

    const result = await answerCaseQuestion({
      question: "What is the applicant's salary?",
      sources: SOURCES,
    })

    expect(result.status).toBe("rejected")
    expect(result.answer).toBeNull()
    expect(result.citations).toEqual([])
    expect(result.reason).toBe("unknown_citation")
  })

  it("does not call the model when no case sources exist", async () => {
    const result = await answerCaseQuestion({
      question: "What documents are in this case?",
      sources: [],
    })

    expect(chatJsonMock).not.toHaveBeenCalled()
    expect(result).toMatchObject({
      status: "insufficient_evidence",
      reason: "no_case_sources",
      citations: [],
      attempts: 0,
    })
  })

  it("fails safely when the model is unavailable", async () => {
    chatJsonMock.mockRejectedValue(new AppError("MODEL_TIMEOUT"))
    const result = await answerCaseQuestion({
      question: "What documents are in this case?",
      sources: SOURCES,
    })
    expect(result).toMatchObject({
      status: "not_generated",
      answer: null,
      reason: "MODEL_TIMEOUT",
    })
  })
})
