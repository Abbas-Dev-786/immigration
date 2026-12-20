import { describe, expect, it } from "vitest"

import {
  parseFollowUpQuestions,
  validateFollowUpResult,
} from "@/lib/follow-ups/validation"

const ALLOWED = new Set(["full_name", "available_funds", "purpose_summary"])
const PROMPTS = new Map([
  ["full_name", "What is your full legal name?"],
  ["available_funds", "How much money is available, and in which currency?"],
  ["purpose_summary", "What is the purpose of this application?"],
])

describe("validateFollowUpResult", () => {
  it("accepts up to three cited factual follow-ups", () => {
    const result = validateFollowUpResult(
      {
        follow_ups: [
          {
            question: "Which bank accounts hold the available funds?",
            reason: "The answer gives a total but not where the money is held.",
            question_keys: ["available_funds"],
          },
          {
            question: "Which institution will you attend, and for which program?",
            reason: "The purpose answer does not name the institution or program.",
            question_keys: ["purpose_summary"],
          },
        ],
        cited_question_keys: ["available_funds", "purpose_summary"],
      },
      ALLOWED,
      PROMPTS
    )

    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.followUps).toHaveLength(2)
    expect(result.citedQuestionKeys).toEqual([
      "available_funds",
      "purpose_summary",
    ])
  })

  it("rejects unknown keys, mismatched citations, and repeated original questions", () => {
    expect(
      validateFollowUpResult(
        {
          follow_ups: [
            {
              question: "Which bank accounts hold the funds?",
              reason: "Not stated.",
              question_keys: ["invented"],
            },
          ],
          cited_question_keys: ["invented"],
        },
        ALLOWED,
        PROMPTS
      )
    ).toEqual({ valid: false, reason: "unknown_question_key" })

    expect(
      validateFollowUpResult(
        {
          follow_ups: [
            {
              question: "Which bank accounts hold the funds?",
              reason: "Not stated.",
              question_keys: ["available_funds"],
            },
          ],
          cited_question_keys: ["available_funds", "full_name"],
        },
        ALLOWED,
        PROMPTS
      )
    ).toEqual({ valid: false, reason: "citation_set_mismatch" })

    expect(
      validateFollowUpResult(
        {
          follow_ups: [
            {
              question: "What is your full legal name?",
              reason: "The answer is vague.",
              question_keys: ["full_name"],
            },
          ],
          cited_question_keys: ["full_name"],
        },
        ALLOWED,
        PROMPTS
      )
    ).toEqual({ valid: false, reason: "question_repeats_original" })
  })

  it("allows an empty round when no vague answers exist", () => {
    expect(
      validateFollowUpResult(
        { follow_ups: [], cited_question_keys: [] },
        ALLOWED,
        PROMPTS
      )
    ).toEqual({ valid: true, followUps: [], citedQuestionKeys: [] })
  })

  it("parses only well-formed stored follow-up snapshots", () => {
    expect(
      parseFollowUpQuestions([
        {
          question: "Which bank accounts hold the funds?",
          reason: "Account details were not supplied.",
          questionKeys: ["available_funds"],
        },
        { question: 123 },
      ])
    ).toEqual([
      {
        question: "Which bank accounts hold the funds?",
        reason: "Account details were not supplied.",
        questionKeys: ["available_funds"],
      },
    ])
  })
})
