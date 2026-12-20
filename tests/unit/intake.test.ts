import { describe, expect, it } from "vitest"

import {
  findMissingRequiredQuestions,
  mapAnswersToIntakeFacts,
  validateIntakeAnswer,
} from "@/lib/intake/answers"
import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"

const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!

function question(key: string) {
  const found = playbook.questions.find((entry) => entry.key === key)
  if (found === undefined) throw new Error(`Missing question ${key}`)
  return found
}

describe("validateIntakeAnswer", () => {
  it("trims and accepts valid text answers", () => {
    expect(
      validateIntakeAnswer(question("full_name"), "  Asha Verma  ")
    ).toEqual({
      valid: true,
      value: "Asha Verma",
    })
  })

  it("rejects empty required answers and overlong answers", () => {
    expect(validateIntakeAnswer(question("full_name"), "   ")).toEqual({
      valid: false,
      reason: "required",
    })
    expect(
      validateIntakeAnswer(question("full_name"), "A".repeat(200))
    ).toEqual({
      valid: false,
      reason: "too_long",
    })
  })

  it("validates ISO dates and select options", () => {
    expect(
      validateIntakeAnswer(question("date_of_birth"), "1990-03-21")
    ).toEqual({
      valid: true,
      value: "1990-03-21",
    })
    expect(
      validateIntakeAnswer(question("date_of_birth"), "21/03/1990")
    ).toEqual({
      valid: false,
      reason: "invalid_date",
    })
    expect(
      validateIntakeAnswer(question("date_of_birth"), "1990-02-31")
    ).toEqual({
      valid: false,
      reason: "invalid_date",
    })
    expect(validateIntakeAnswer(question("previous_refusals"), "yes")).toEqual({
      valid: true,
      value: "yes",
    })
    expect(
      validateIntakeAnswer(question("previous_refusals"), "maybe")
    ).toEqual({
      valid: false,
      reason: "invalid_option",
    })
  })
})

describe("intake answer helpers", () => {
  it("lists missing required question keys while ignoring optional blanks", () => {
    const missing = findMissingRequiredQuestions(playbook, {
      full_name: "Asha Verma",
      date_of_birth: "1990-03-21",
      documents_available: "",
    })

    expect(missing).toContain("passport_number")
    expect(missing).toContain("purpose_summary")
    expect(missing).not.toContain("documents_available")
    expect(missing).not.toContain("full_name")
  })

  it("maps canonical answers for deterministic document QA", () => {
    expect(
      mapAnswersToIntakeFacts(playbook, {
        full_name: "Asha Verma",
        date_of_birth: "1990-03-21",
        passport_number: "P1234567",
        passport_expiry: "2030-05-01",
        purpose_summary: "Study",
      })
    ).toEqual([
      {
        questionKey: "full_name",
        canonicalKey: "full_name",
        value: "Asha Verma",
      },
      {
        questionKey: "date_of_birth",
        canonicalKey: "date_of_birth",
        value: "1990-03-21",
      },
      {
        questionKey: "passport_number",
        canonicalKey: "passport_number",
        value: "P1234567",
      },
      {
        questionKey: "passport_expiry",
        canonicalKey: "passport_expiry",
        value: "2030-05-01",
      },
    ])
  })
})
