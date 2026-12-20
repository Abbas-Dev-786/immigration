import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppError } from "@/lib/errors"
import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"

vi.mock("@/lib/inference/fireworks", () => ({ chatJson: vi.fn() }))

import { chatJson } from "@/lib/inference/fireworks"
import { generateIntakeFollowUps } from "@/lib/inference/intake-follow-ups"

const chatJsonMock = vi.mocked(chatJson)
const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!
const answers = {
  full_name: "Asha Verma",
  available_funds: "About 20 lakh",
  purpose_summary: "To study.",
}

function modelResult(json: unknown, overrides: Record<string, unknown> = {}) {
  return {
    json,
    rawContent: JSON.stringify(json),
    finishReason: "stop",
    usage: { promptTokens: 80, completionTokens: 30, totalTokens: 110 },
    providerRequestId: "req-1",
    durationMs: 20,
    attempts: 1,
    ...overrides,
  }
}

beforeEach(() => vi.clearAllMocks())

describe("generateIntakeFollowUps", () => {
  it("returns validated follow-ups grounded in answered question keys", async () => {
    chatJsonMock.mockResolvedValue(
      modelResult({
        follow_ups: [
          {
            question: "Which bank accounts hold the available funds?",
            reason: "The answer gives an approximate total without account details.",
            question_keys: ["available_funds"],
          },
        ],
        cited_question_keys: ["available_funds"],
      })
    )

    const result = await generateIntakeFollowUps({ playbook, answers })

    expect(result).toMatchObject({
      status: "valid",
      reason: null,
      citedQuestionKeys: ["available_funds"],
      promptVersion: "intake_follow_up_v1",
      schemaVersion: "intake_follow_up_schema_v1",
    })
    expect(result.followUps).toEqual([
      {
        question: "Which bank accounts hold the available funds?",
        reason: "The answer gives an approximate total without account details.",
        questionKeys: ["available_funds"],
      },
    ])
    const request = chatJsonMock.mock.calls[0]?.[0]
    expect(request?.schemaName).toBe("intake_follow_up_schema_v1")
    expect(JSON.stringify(request?.messages)).toContain("available_funds")
  })

  it("retries once when citation keys are inconsistent", async () => {
    chatJsonMock
      .mockResolvedValueOnce(
        modelResult({
          follow_ups: [
            {
              question: "Which bank accounts hold the funds?",
              reason: "Account details are missing.",
              question_keys: ["available_funds"],
            },
          ],
          cited_question_keys: [],
        })
      )
      .mockResolvedValueOnce(
        modelResult(
          {
            follow_ups: [
              {
                question: "Which bank accounts hold the funds?",
                reason: "Account details are missing.",
                question_keys: ["available_funds"],
              },
            ],
            cited_question_keys: ["available_funds"],
          },
          { attempts: 2, durationMs: 30 }
        )
      )

    const result = await generateIntakeFollowUps({ playbook, answers })

    expect(chatJsonMock).toHaveBeenCalledTimes(2)
    expect(result.status).toBe("valid")
    expect(result.attempts).toBe(3)
    expect(result.durationMs).toBe(50)
    expect(JSON.stringify(chatJsonMock.mock.calls[1]?.[0]?.messages)).toContain(
      "citation_set_mismatch"
    )
  })

  it("rejects invalid output after retry and fails safely on model errors", async () => {
    chatJsonMock.mockResolvedValue(
      modelResult({
        follow_ups: [
          {
            question: "What is your salary?",
            reason: "Not supplied.",
            question_keys: ["invented"],
          },
        ],
        cited_question_keys: ["invented"],
      })
    )
    const rejected = await generateIntakeFollowUps({ playbook, answers })
    expect(rejected.status).toBe("rejected")
    expect(rejected.followUps).toEqual([])
    expect(rejected.reason).toBe("unknown_question_key")

    chatJsonMock.mockRejectedValue(new AppError("MODEL_TIMEOUT"))
    const failed = await generateIntakeFollowUps({ playbook, answers })
    expect(failed).toMatchObject({
      status: "not_generated",
      reason: "MODEL_TIMEOUT",
    })
  })

  it("does not call the model when there are no intake answers", async () => {
    const result = await generateIntakeFollowUps({ playbook, answers: {} })
    expect(chatJsonMock).not.toHaveBeenCalled()
    expect(result).toMatchObject({
      status: "not_generated",
      reason: "no_intake_answers",
      followUps: [],
    })
  })
})
