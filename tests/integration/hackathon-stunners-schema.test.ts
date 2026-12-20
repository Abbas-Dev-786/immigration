import { describe, expect, it } from "vitest"

import { definition } from "./helpers/database-definition"

describe("Hackathon stunner AI artifacts schema", () => {
  it("stores append-only grounded Q&A, follow-ups, and Red Team snapshots", () => {
    expect(definition.tables.case_questions?.columns).toMatchObject({
      case_id: { notNull: true },
      question: { notNull: true },
      status: { notNull: true },
      citations: { notNull: true },
      model_id: { notNull: true },
      prompt_version: { notNull: true },
      schema_version: { notNull: true },
    })
    expect(definition.tables.intake_follow_up_rounds?.columns).toMatchObject({
      case_id: { notNull: true },
      intake_session_id: { notNull: true },
      status: { notNull: true },
      follow_ups: { notNull: true },
      cited_question_keys: { notNull: true },
      model_id: { notNull: true },
    })
    expect(definition.tables.red_team_reviews?.columns).toMatchObject({
      case_id: { notNull: true },
      status: { notNull: true },
      advocate_summary: { notNull: true },
      challenger_summary: { notNull: true },
      advocate_citation_ids: { notNull: true },
      challenger_citation_ids: { notNull: true },
      model_id: { notNull: true },
    })
  })

  it("enforces allowed AI artifact statuses at the database boundary", () => {
    expect(
      definition.tables.case_questions?.checks.some((check) =>
        check.includes("insufficient_evidence")
      )
    ).toBe(true)
    expect(
      definition.tables.intake_follow_up_rounds?.checks.some((check) =>
        check.includes("not_generated")
      )
    ).toBe(true)
    expect(
      definition.tables.red_team_reviews?.checks.some((check) =>
        check.includes("rejected")
      )
    ).toBe(true)
  })

  it("exposes only owner-scoped SELECT policies to authenticated clients", () => {
    for (const tableName of [
      "case_questions",
      "intake_follow_up_rounds",
      "red_team_reviews",
    ]) {
      const table = definition.tables[tableName]
      expect(table?.rlsEnabled).toBe(true)
      const policies = table?.policies ?? []
      expect(policies).toHaveLength(1)
      expect(policies[0]).toMatchObject({
        operation: "select",
        role: "authenticated",
      })
      expect(policies[0]?.expression).toContain("owner_id = (select auth.uid())")
    }
  })
})
