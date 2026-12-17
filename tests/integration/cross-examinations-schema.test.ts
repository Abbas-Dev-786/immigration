import { describe, expect, it } from "vitest";

describe("cross examinations schema", () => {
  it("defines the expected columns and constraints", async () => {
    const { definition } = await import("./helpers/database-definition");

    expect(definition.tables.cross_examinations).toBeDefined();
    expect(definition.tables.cross_examinations.columns.status.type).toBe("text");
    expect(definition.tables.cross_examinations.columns.advocate_summary.type).toBe("text");
    expect(definition.tables.cross_examinations.columns.prosecutor_summary.type).toBe("text");
  });
});
