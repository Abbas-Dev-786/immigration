import { describe, expect, it } from "vitest"

import { validateIntakeSummary } from "@/lib/intake/summary"

const ALLOWED = new Set(["full_name", "purpose_summary", "available_funds"])

function raw(overrides: Record<string, unknown> = {}) {
  return {
    overview: "Asha is applying to study and has provided a factual overview.",
    key_facts: [
      { label: "Applicant", value: "Asha Verma", question_keys: ["full_name"] },
    ],
    follow_up_questions: [
      {
        question: "Which bank accounts hold the available funds?",
        reason: "The client gave an amount but not the account details.",
        question_keys: ["available_funds"],
      },
    ],
    cited_question_keys: ["full_name", "available_funds"],
    ...overrides,
  }
}

describe("validateIntakeSummary", () => {
  it("accepts a grounded summary and converts it to the domain shape", () => {
    const result = validateIntakeSummary(raw(), ALLOWED)
    expect(result).toEqual({
      valid: true,
      summary: {
        overview:
          "Asha is applying to study and has provided a factual overview.",
        keyFacts: [
          {
            label: "Applicant",
            value: "Asha Verma",
            questionKeys: ["full_name"],
          },
        ],
        followUpQuestions: [
          {
            question: "Which bank accounts hold the available funds?",
            reason: "The client gave an amount but not the account details.",
            questionKeys: ["available_funds"],
          },
        ],
        citedQuestionKeys: ["full_name", "available_funds"],
      },
    })
  })

  it("rejects unknown question keys anywhere in the summary", () => {
    const result = validateIntakeSummary(
      raw({
        key_facts: [
          {
            label: "Applicant",
            value: "Asha Verma",
            question_keys: ["invented_key"],
          },
        ],
      }),
      ALLOWED
    )
    expect(result).toEqual({
      valid: false,
      reason: "key_fact_unknown_question_key",
    })

    const followUp = validateIntakeSummary(
      raw({
        follow_up_questions: [
          {
            question: "What else?",
            reason: "Need more facts.",
            question_keys: ["not_supplied"],
          },
        ],
      }),
      ALLOWED
    )
    expect(followUp).toEqual({
      valid: false,
      reason: "follow_up_unknown_question_key",
    })
  })

  it("rejects empty overview, empty facts, duplicates, and too many follow-ups", () => {
    expect(validateIntakeSummary(raw({ overview: "  " }), ALLOWED)).toEqual({
      valid: false,
      reason: "overview_length",
    })
    expect(validateIntakeSummary(raw({ key_facts: [] }), ALLOWED)).toEqual({
      valid: false,
      reason: "key_facts_count",
    })
    expect(
      validateIntakeSummary(
        raw({ cited_question_keys: ["full_name", "full_name"] }),
        ALLOWED
      )
    ).toEqual({ valid: false, reason: "duplicate_citation" })
    expect(
      validateIntakeSummary(
        raw({
          follow_up_questions: Array.from({ length: 6 }, () => ({
            question: "A follow-up?",
            reason: "Because.",
            question_keys: ["full_name"],
          })),
        }),
        ALLOWED
      )
    ).toEqual({ valid: false, reason: "follow_up_count" })
  })

  it("rejects malformed JSON shapes", () => {
    expect(validateIntakeSummary({ nope: true }, ALLOWED)).toEqual({
      valid: false,
      reason: "schema_invalid",
    })
  })
})
