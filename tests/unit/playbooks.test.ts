import { describe, expect, it } from "vitest"

import { getChecklistTemplate } from "@/lib/checklists/templates"
import {
  DEFAULT_PLAYBOOK_KEY,
  PLAYBOOKS,
  getPlaybook,
} from "@/lib/playbooks/catalog"

describe("playbook catalog", () => {
  it("ships multiple country and route starter playbooks with valid templates", () => {
    expect(PLAYBOOKS.length).toBeGreaterThanOrEqual(3)
    expect(
      new Set(PLAYBOOKS.map((playbook) => playbook.countryCode)).size
    ).toBeGreaterThanOrEqual(2)
    expect(new Set(PLAYBOOKS.map((playbook) => playbook.key)).size).toBe(
      PLAYBOOKS.length
    )

    for (const playbook of PLAYBOOKS) {
      expect(playbook.version).toMatch(/^\d+\.\d+\.\d+$/)
      expect(getChecklistTemplate(playbook.templateKey)).not.toBeNull()
      const safetyCopy =
        `${playbook.name} ${playbook.description} ${playbook.verificationNote}`.toLowerCase()
      expect(safetyCopy).toContain("starter")
      expect(safetyCopy).toContain("verify")
      expect(playbook.questions.length).toBeGreaterThanOrEqual(6)
    }
  })

  it("defaults to the Canada study-permit starter playbook", () => {
    const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)
    expect(playbook?.countryCode).toBe("CA")
    expect(playbook?.routeName.toLowerCase()).toContain("study permit")
    expect(playbook?.templateKey).toBe("canada-study-permit-starter")
  })

  it("defines unique questions and canonical keys for document comparison", () => {
    for (const playbook of PLAYBOOKS) {
      const questionKeys = playbook.questions.map((question) => question.key)
      expect(new Set(questionKeys).size).toBe(questionKeys.length)

      const canonicalKeys = playbook.questions.flatMap((question) =>
        question.canonicalKey === null ? [] : [question.canonicalKey]
      )
      expect(new Set(canonicalKeys).size).toBe(canonicalKeys.length)

      for (const question of playbook.questions) {
        expect(question.prompt.length).toBeGreaterThan(3)
        if (question.type === "single_select" || question.type === "boolean") {
          expect(question.options.length).toBeGreaterThanOrEqual(2)
        }
        if (question.canonicalKey !== null) {
          expect([
            "full_name",
            "date_of_birth",
            "passport_number",
            "passport_expiry",
          ]).toContain(question.canonicalKey)
        }
      }

      for (const canonicalKey of [
        "full_name",
        "date_of_birth",
        "passport_number",
        "passport_expiry",
      ]) {
        expect(canonicalKeys).toContain(canonicalKey)
      }
    }
  })

  it("returns null for unknown keys or mismatched versions", () => {
    expect(getPlaybook("missing")).toBeNull()
    expect(getPlaybook(DEFAULT_PLAYBOOK_KEY, "9.9.9")).toBeNull()
    expect(getPlaybook(DEFAULT_PLAYBOOK_KEY, "1.0.0")).not.toBeNull()
  })
})
