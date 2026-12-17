import { describe, expect, it } from "vitest";

import { isAppError } from "@/lib/errors";
import {
  insertCrossExamination,
  listCrossExaminationsForCandidate,
  listCrossExaminationsForCase,
} from "@/lib/data/cross-examinations";
import type {
  CrossExaminationInsert,
  CrossExaminationRow,
} from "@/lib/supabase/database.types";
import type { TypedSupabaseClient } from "@/lib/supabase/types";


class SelectQuery {
  private readonly rows: CrossExaminationRow[];
  private readonly table: "candidate_matches" | "cross_examinations";
  private readonly fail: boolean;
  private candidateMatchId?: string;
  private caseId?: string;
  private candidateMatchIds?: readonly string[];
  private orderColumn?: "generated_at";
  private ascending = true;

  constructor(
    table: "candidate_matches" | "cross_examinations",
    rows: CrossExaminationRow[],
    fail: boolean,
  ) {
    this.table = table;
    this.rows = rows;
    this.fail = fail;
  }

  eq(column: "candidate_match_id" | "case_id", value: string): this {
    if (column === "candidate_match_id") this.candidateMatchId = value;
    else this.caseId = value;
    return this;
  }

  in(column: "candidate_match_id", values: readonly string[]): this {
    this.candidateMatchIds = values;
    return this;
  }

  order(column: "generated_at", options: { ascending: boolean }): this {
    this.orderColumn = column;
    this.ascending = options.ascending;
    return this;
  }

  private async execute(): Promise<{ data: unknown; error: { message: string } | null }> {
    if (this.fail) {
      return { data: null, error: { message: `${this.table} query failed` } };
    }

    if (this.table === "candidate_matches") {
      const candidates = [
        { id: "candidate-1", case_id: "case-1" },
        { id: "candidate-2", case_id: "case-1" },
        { id: "candidate-3", case_id: "case-2" },
      ];
      const data = this.caseId === undefined
        ? candidates
        : candidates.filter((candidate) => candidate.case_id === this.caseId);
      return { data, error: null };
    }

    let data = this.rows;
    if (this.candidateMatchId !== undefined) {
      data = data.filter((row) => row.candidate_match_id === this.candidateMatchId);
    }
    const candidateMatchIds = this.candidateMatchIds;
    if (candidateMatchIds !== undefined) {
      data = data.filter((row) => candidateMatchIds.includes(row.candidate_match_id));
    }
    if (this.orderColumn === "generated_at") {
      data = [...data].sort((a, b) =>
        this.ascending ? a.generated_at.localeCompare(b.generated_at) : b.generated_at.localeCompare(a.generated_at),
      );
    }
    return { data, error: null };
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

class InMemorySupabase {
  readonly rows: CrossExaminationRow[] = [];
  readonly operations: string[] = [];
  private nextId = 1;
  private failCandidateQuery = false;

  failNextCandidateQuery(): void {
    this.failCandidateQuery = true;
  }

  private insertRow(input: CrossExaminationInsert): CrossExaminationRow {
    const row: CrossExaminationRow = {
      id: `cross-${this.nextId}`,
      candidate_match_id: input.candidate_match_id,
      status: input.status,
      advocate_summary: input.advocate_summary,
      prosecutor_summary: input.prosecutor_summary,
      advocate_fact_ids: input.advocate_fact_ids ?? [],
      prosecutor_fact_ids: input.prosecutor_fact_ids ?? [],
      reason: input.reason ?? null,
      generated_at: input.generated_at ?? `2026-12-17T10:00:${String(this.nextId).padStart(2, "0")}.000Z`,
      model_id: input.model_id,
      prompt_version: input.prompt_version,
      schema_version: input.schema_version,
    };
    this.nextId += 1;
    this.rows.push(row);
    return row;
  }

  from(table: "candidate_matches" | "cross_examinations") {
    this.operations.push(`${table}:select`);
    const query = new SelectQuery(
      table,
      this.rows,
      table === "candidate_matches" && this.failCandidateQuery,
    );
    if (table === "candidate_matches") {
      return { select: () => query };
    }

    return {
      select: () => query,
      insert: (input: CrossExaminationInsert) => {
        this.operations.push("cross_examinations:insert");
        const row = this.insertRow(input);
        return {
          select: () => ({
            single: async () => ({ data: row, error: null }),
          }),
        };
      },
    };
  }

  asClient(): TypedSupabaseClient {
    return this as unknown as TypedSupabaseClient;
  }
}

const baseInput: CrossExaminationInsert = {
  candidate_match_id: "candidate-1",
  status: "valid",
  advocate_summary: "supports match",
  prosecutor_summary: "challenges match",
  advocate_fact_ids: ["fact-1"],
  prosecutor_fact_ids: ["fact-2"],
  reason: null,
  model_id: "accounts/fireworks/models/glm-5p3-flash",
  prompt_version: "cross_examination_v1",
  schema_version: "cross_examination_v1",
};

describe("cross examination data access", () => {
  it("inserts and lists cross examinations", async () => {
    const store = new InMemorySupabase();
    const client = store.asClient();

    const inserted = await insertCrossExamination(client, baseInput);
    const rows = await listCrossExaminationsForCandidate(client, "candidate-1");

    expect(inserted).toEqual({
      id: "cross-1",
      candidateId: "candidate-1",
      status: "valid",
      advocateSummary: "supports match",
      prosecutorSummary: "challenges match",
      advocateFactIds: ["fact-1"],
      prosecutorFactIds: ["fact-2"],
      reason: null,
      generatedAt: "2026-12-17T10:00:01.000Z",
      modelId: "accounts/fireworks/models/glm-5p3-flash",
      promptVersion: "cross_examination_v1",
      schemaVersion: "cross_examination_v1",
    });
    expect(rows.some((row) => row.id === inserted.id)).toBe(true);
    expect(store.operations).not.toContain("cross_examinations:update");
    expect(store.operations).not.toContain("cross_examinations:delete");
  });

  it("lists only the requested candidate and maps every immutable field", async () => {
    const store = new InMemorySupabase();
    const client = store.asClient();
    await insertCrossExamination(client, {
      ...baseInput,
      generated_at: "2026-12-17T10:00:01.000Z",
    });
    await insertCrossExamination(client, {
      ...baseInput,
      status: "rejected",
      reason: "advocate_fact_out_of_group",
      generated_at: "2026-12-17T10:00:02.000Z",
    });
    await insertCrossExamination(client, {
      ...baseInput,
      candidate_match_id: "candidate-2",
      generated_at: "2026-12-17T10:00:03.000Z",
    });

    const rows = await listCrossExaminationsForCandidate(client, "candidate-1");

    expect(rows.map((row) => row.id)).toEqual(["cross-1", "cross-2"]);
    expect(rows.map((row) => row.status)).toEqual(["valid", "rejected"]);
    expect(rows.map((row) => row.reason)).toEqual([null, "advocate_fact_out_of_group"]);
    expect(rows.every((row) => row.candidateId === "candidate-1")).toBe(true);
  });

  it("lists cross examinations for every candidate in the case", async () => {
    const store = new InMemorySupabase();
    const client = store.asClient();
    await insertCrossExamination(client, {
      ...baseInput,
      generated_at: "2026-12-17T10:00:02.000Z",
    });
    await insertCrossExamination(client, {
      ...baseInput,
      candidate_match_id: "candidate-2",
      generated_at: "2026-12-17T10:00:01.000Z",
    });

    const rows = await listCrossExaminationsForCase(client, "case-1");

    expect(rows.map((row) => row.id)).toEqual(["cross-2", "cross-1"]);
    expect(rows.map((row) => row.candidateId)).toEqual(["candidate-2", "candidate-1"]);
  });

  it("returns an empty case list when the case has no candidates", async () => {
    const store = new InMemorySupabase();
    const client = store.asClient();

    const rows = await listCrossExaminationsForCase(client, "missing-case");

    expect(rows).toEqual([]);
  });

  it("wraps database errors as application errors", async () => {
    const store = new InMemorySupabase();
    store.failNextCandidateQuery();
    const client = store.asClient();

    try {
      await listCrossExaminationsForCase(client, "case-1");
      throw new Error("Expected DB_ERROR");
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) expect(error.code).toBe("DB_ERROR");
    }
  });
});
