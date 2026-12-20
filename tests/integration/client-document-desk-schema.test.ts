import { describe, expect, it } from "vitest"

import { definition } from "./helpers/database-definition"

describe("Client Document Desk schema", () => {
  it.each([
    "clients",
    "checklist_items",
    "upload_links",
    "document_versions",
    "qa_findings",
    "reminders",
    "intake_sessions",
    "intake_answers",
    "case_questions",
    "intake_follow_up_rounds",
    "red_team_reviews",
  ])("enables RLS and owner-scoped SELECT only on %s", (tableName) => {
    const table = definition.tables[tableName]
    expect(table).toBeDefined()
    expect(table?.rlsEnabled).toBe(true)

    const selectPolicies =
      table?.policies.filter((policy) => policy.operation === "select") ?? []
    expect(selectPolicies).toHaveLength(1)
    expect(selectPolicies[0]?.role).toBe("authenticated")
    expect(
      table?.policies.some((policy) => policy.operation === "update")
    ).toBe(false)
    expect(
      table?.policies.some((policy) => policy.operation === "delete")
    ).toBe(false)
  })

  it("stores checklist state and client ownership fields required by the workflow", () => {
    expect(definition.tables.checklist_items?.columns).toMatchObject({
      case_id: { notNull: true },
      required: { notNull: true },
      status: { notNull: true },
      sort_order: { notNull: true },
    })
    expect(definition.tables.clients?.columns).toMatchObject({
      owner_id: { notNull: true },
      full_name: { notNull: true },
    })
    expect(definition.tables.upload_links?.columns).toMatchObject({
      case_id: { notNull: true },
      token_hash: { notNull: true },
      expires_at: { notNull: true },
    })
  })
})
