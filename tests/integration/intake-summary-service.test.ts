import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppError } from "@/lib/errors"
import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"

vi.mock("@/lib/inference/fireworks", () => ({
  chatJson: vi.fn(),
}))

import { chatJson } from "@/lib/inference/fireworks"
import { summarizeIntake } from "@/lib/inference/intake-summary"

const chatJsonMock = vi.mocked(chatJson)
const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!
const answers = {
  full_name: "Asha Verma",
  date_of_birth: "1990-03-21",
  passport_number: "P1234567",
  passport_expiry: "2030-05-01",
  purpose_summary: "Study a master's degree in data analytics.",
  education_background: "BSc Computer Science, 2012",
  employment_background: "Data analyst at Example Ltd for four years",
  available_funds: "INR 25,00,000",
  funding_source: "Savings and an education loan",
  previous_refusals: "no",
  documents_available: "Passport, transcripts, bank statements",
  institution_and_program: "Example University — MSc Data Analytics",
  study_plan: "The program builds on my analytics experience.",
}

function validRaw() {
  return {
    overview:
      "Asha is applying to study data analytics and reports available funds and supporting documents.",
    key_facts: [
      { label: "Applicant", value: "Asha Verma", question_keys: ["full_name"] },
      {
        label: "Available funds",
        value: "INR 25,00,000",
        question_keys: ["available_funds"],
      },
    ],
    follow_up_questions: [
      {
        question: "Which bank accounts hold the available funds?",
        reason: "The amount was provided without account details.",
        question_keys: ["available_funds"],
      },
    ],
    cited_question_keys: ["full_name", "available_funds", "purpose_summary"],
  }
}

function mockChat(json: unknown, rawContent = JSON.stringify(json)) {
  return {
    json,
    rawContent,
    finishReason: "stop",
    usage: null,
    providerRequestId: "req-1",
    durationMs: 10,
    attempts: 1,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("summarizeIntake", () => {
  it("returns a validated, grounded summary on the first model call", async () => {
    chatJsonMock.mockResolvedValue(mockChat(validRaw()))

    const result = await summarizeIntake({ playbook, answers })

    expect(result).toMatchObject({
      status: "valid",
      reason: null,
      citedQuestionKeys: ["full_name", "available_funds", "purpose_summary"],
      summary: {
        overview: validRaw().overview,
        keyFacts: expect.arrayContaining([
          {
            label: "Applicant",
            value: "Asha Verma",
            questionKeys: ["full_name"],
          },
        ]),
      },
    })
    expect(chatJsonMock).toHaveBeenCalledTimes(1)
    const request = chatJsonMock.mock.calls[0]?.[0]
    expect(request?.schemaName).toBe("intake_summary_schema_v1")
    const userMessage = request?.messages.find(
      (message) => message.role === "user"
    )
    expect(JSON.stringify(userMessage?.content)).toContain("Asha Verma")
    expect(JSON.stringify(userMessage?.content)).not.toContain("password")
  })

  it("retries once with a correction when the model cites an unknown question", async () => {
    chatJsonMock
      .mockResolvedValueOnce(
        mockChat({
          ...validRaw(),
          cited_question_keys: ["full_name", "invented_key"],
        })
      )
      .mockResolvedValueOnce(mockChat(validRaw()))

    const result = await summarizeIntake({ playbook, answers })

    expect(result.status).toBe("valid")
    expect(chatJsonMock).toHaveBeenCalledTimes(2)
    const retryMessages = chatJsonMock.mock.calls[1]?.[0].messages ?? []
    expect(JSON.stringify(retryMessages.at(-1)?.content)).toContain("rejected")
  })

  it("returns rejected without throwing when the corrective retry is still invalid", async () => {
    chatJsonMock.mockResolvedValue(
      mockChat({
        ...validRaw(),
        cited_question_keys: ["full_name", "invented_key"],
      })
    )

    const result = await summarizeIntake({ playbook, answers })

    expect(result).toMatchObject({
      status: "rejected",
      summary: null,
      citedQuestionKeys: [],
      reason: "unknown_citation",
    })
    expect(chatJsonMock).toHaveBeenCalledTimes(2)
  })

  it("returns not_generated on model failure without losing answers", async () => {
    chatJsonMock.mockRejectedValue(new AppError("MODEL_TIMEOUT"))

    const result = await summarizeIntake({ playbook, answers })

    expect(result).toEqual({
      status: "not_generated",
      summary: null,
      citedQuestionKeys: [],
      reason: "MODEL_TIMEOUT",
    })
  })
})
