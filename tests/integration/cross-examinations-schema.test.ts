import { describe, expect, expectTypeOf, it } from "vitest";

import type {
  CrossExaminationInsert,
  CrossExaminationStatus,
} from "@/lib/supabase/database.types";

const REQUIRED_COLUMNS = [
  { name: "id", type: "uuid", notNull: true, defaultValue: "gen_random_uuid()" },
  { name: "candidate_match_id", type: "uuid", notNull: true, defaultValue: null },
  { name: "status", type: "text", notNull: true, defaultValue: null },
  { name: "advocate_summary", type: "text", notNull: true, defaultValue: null },
  { name: "prosecutor_summary", type: "text", notNull: true, defaultValue: null },
  { name: "advocate_fact_ids", type: "text[]", notNull: true, defaultValue: "'{}'" },
  { name: "prosecutor_fact_ids", type: "text[]", notNull: true, defaultValue: "'{}'" },
  { name: "reason", type: "text", notNull: false, defaultValue: null },
  { name: "generated_at", type: "timestamptz", notNull: true, defaultValue: "now()" },
  { name: "model_id", type: "text", notNull: true, defaultValue: null },
  { name: "prompt_version", type: "text", notNull: true, defaultValue: null },
  { name: "schema_version", type: "text", notNull: true, defaultValue: null },
] as const;

describe("cross examinations schema", () => {
  it("defines all required columns with nullability and defaults", async () => {
    const { definition } = await import("./helpers/database-definition");
    const table = definition.tables.cross_examinations;

    expect(table).toBeDefined();
    expect(Object.keys(table?.columns ?? {})).toEqual(REQUIRED_COLUMNS.map(({ name }) => name));

    for (const expected of REQUIRED_COLUMNS) {
      expect(table?.columns[expected.name]).toEqual(expected);
    }
  });

  it("constrains status to the three allowed values", async () => {
    const { definition } = await import("./helpers/database-definition");

    expect(definition.tables.cross_examinations?.checks).toContain(
      "status in ('valid', 'rejected', 'not_generated')",
    );
  });

  it("enables RLS with owner-only select and insert access", async () => {
    const { definition } = await import("./helpers/database-definition");
    const table = definition.tables.cross_examinations;

    expect(table?.rlsEnabled).toBe(true);

    const selectPolicy = table?.policies.find((policy) => policy.name === "cross_examinations_select_own");
    const insertPolicy = table?.policies.find((policy) => policy.name === "cross_examinations_insert_own");

    expect(selectPolicy).toMatchObject({
      table: "cross_examinations",
      operation: "select",
      role: "authenticated",
    });
    expect(selectPolicy?.expression).toContain("join public.cases c on c.id = cm.case_id");
    expect(selectPolicy?.expression).toContain("where cm.id = cross_examinations.candidate_match_id");
    expect(selectPolicy?.expression).toContain("and c.owner_id = (select auth.uid())");

    expect(insertPolicy).toMatchObject({
      table: "cross_examinations",
      operation: "insert",
      role: "authenticated",
    });
    expect(insertPolicy?.expression).toContain("join public.cases c on c.id = cm.case_id");
    expect(insertPolicy?.expression).toContain("where cm.id = cross_examinations.candidate_match_id");
    expect(insertPolicy?.expression).toContain("and c.owner_id = (select auth.uid())");
  });

  it("does not define update or delete policies", async () => {
    const { definition } = await import("./helpers/database-definition");
    const operations = definition.tables.cross_examinations?.policies.map((policy) => policy.operation);

    expect(operations).toEqual(["select", "insert"]);
    expect(operations).not.toContain("update");
    expect(operations).not.toContain("delete");
  });

  it("requires status in the insert type", () => {
    expectTypeOf<CrossExaminationInsert["status"]>().toEqualTypeOf<CrossExaminationStatus>();
  });
});
