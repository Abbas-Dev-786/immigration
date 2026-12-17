# Adversarial Identity Courtroom & Filing-Grade Proof Pack Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a two-agent adversarial review of every candidate identity match and a downloadable filing-grade proof pack that records the full source → fact → comparison → AI review → human decision → audit chain.

**Architecture:** Keep deterministic reconciliation authoritative. Add a new append-only `cross_examinations` table, a two-call Fireworks inference stage, a strict citation validator, a candidate-level API route, a courtroom UI panel, and a case-level proof-pack export. The human reviewer remains the only decision-maker.

**Tech Stack:** Next.js 16, React 19, TypeScript, Supabase Postgres, Fireworks Nexus, Zod, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-adversarial-courtroom-proof-pack-design.md`

---

## Global Constraints

- Keep the pinned Fireworks model: `accounts/fireworks/models/glm-5p3-flash`.
- No closed-model fallback.
- No automatic identity merges.
- No legal advice or eligibility claims.
- No real client data in the demo.
- Every AI argument must cite only facts from the candidate’s deterministic evidence.
- The human reviewer is the only decision-maker.
- The proof pack is an audit artifact, not a legal filing.
- Preserve the original extracted raw values.
- Never mutate the original candidate row when cross-examining.
- Cross-examination records are append-only.
- The demo must fit inside two minutes.

---

## Review Focus

- **Advocate citing a conflicting fact:** the validator must reject it.
- **Prosecutor citing a supporting fact:** the validator must reject it.
- **A model call failing on one side:** the API must still return a deterministic, useful result and not crash.
- **A user trying to cross-examine another user’s case:** the API must return `404`, matching the existing RLS pattern and avoiding resource disclosure.
- **A proof pack export for a case with no cross-examinations:** the export must still work and clearly show that none were generated.
- **A proof pack export for a case with rejected AI arguments:** the export must show the rejection reason and still include the deterministic comparison.

---

## Task 1: Add the `cross_examinations` migration and domain types

**Files:**

- Create: `supabase/migrations/0004_cross_examinations.sql`
- Modify: `lib/supabase/database.types.ts`
- Modify: `lib/types.ts`
- Test: `tests/integration/cross-examinations-schema.test.ts`

**Interfaces:**

- Produces:
  - `CrossExaminationStatus = "valid" | "rejected" | "not_generated"`
  - `CrossExaminationRow`
  - `CrossExaminationInsert`

**Steps:**

- [ ] **Step 1: Write the failing schema test**

```ts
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
```

- [ ] **Step 2: Run the schema test and verify it fails**

```bash
pnpm test tests/integration/cross-examinations-schema.test.ts
```

Expected: `FAIL` because the migration and types do not exist.

- [ ] **Step 3: Create the migration**

Create `0004_cross_examinations.sql` with:

- `id uuid primary key default gen_random_uuid()`
- `candidate_match_id uuid not null references candidate_matches(id) on delete cascade`
- `status text not null check (status in ('valid','rejected','not_generated'))`
- `advocate_summary text not null`
- `prosecutor_summary text not null`
- `advocate_fact_ids text[] not null default '{}'`
- `prosecutor_fact_ids text[] not null default '{}'`
- `generated_at timestamptz not null default now()`
- `model_id text not null`
- `prompt_version text not null`
- `schema_version text not null`
- `reason text` (nullable; records why the cross-examination was rejected or not generated)

Add RLS policies that allow only the case owner to select and insert.

- [ ] **Step 4: Add the generated TypeScript types**

Update `lib/supabase/database.types.ts` and re-export the new types from `lib/types.ts`.

- [ ] **Step 5: Run the schema test and verify it passes**

```bash
pnpm test tests/integration/cross-examinations-schema.test.ts
```

Expected: `PASS`.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/0004_cross_examinations.sql lib/supabase/database.types.ts lib/types.ts tests/integration/cross-examinations-schema.test.ts
git commit -m "add cross examinations schema"
```

---

## Task 2: Add cross-examination inference contracts

**Files:**

- Create: `lib/inference/cross-examine.ts`
- Modify: `lib/inference/schemas.ts`
- Modify: `lib/inference/prompts.ts`
- Test: `tests/unit/cross-examine.test.ts`

**Interfaces:**

- Consumes:
  - `chatJson`
  - `ChatMessage`
  - `ComparisonStatus`
  - `Json`
- Produces:

```ts
export interface CrossExaminationFactRef {
  readonly id: string;
  readonly attributeType: string;
  readonly rawValue: string;
  readonly sourceQuote: string | null;
  readonly sourcePage: number | null;
}

export interface CrossExaminationEvidenceInput {
  readonly attributeType: string;
  readonly comparisonStatus: ComparisonStatus;
  readonly comparisonMethod: string;
  readonly details: Json;
  readonly factA: CrossExaminationFactRef | null;
  readonly factB: CrossExaminationFactRef | null;
}

export interface CrossExaminationInput {
  readonly candidateId: string;
  readonly mentionA: {
    readonly document: string;
    readonly role: string | null;
    readonly displayName: string | null;
  };
  readonly mentionB: {
    readonly document: string;
    readonly role: string | null;
    readonly displayName: string | null;
  };
  readonly ranking: {
    readonly score: number;
    readonly label: string | null;
    readonly coverage: number | null;
    readonly conflicts: number;
  };
  readonly evidence: readonly CrossExaminationEvidenceInput[];
}

export interface CrossExaminationResult {
  readonly status: "valid" | "rejected" | "not_generated";
  readonly advocateSummary: string | null;
  readonly prosecutorSummary: string | null;
  readonly advocateFactIds: readonly string[];
  readonly prosecutorFactIds: readonly string[];
  readonly reason: string | null;
}

export async function crossExamineCandidate(
  input: CrossExaminationInput,
): Promise<CrossExaminationResult>;
```

**Steps:**

- [ ] **Step 1: Write the failing inference test**

```ts
import { describe, expect, it, vi } from "vitest";

describe("crossExamineCandidate", () => {
  it("returns both arguments when both model calls succeed", async () => {
    const chatJson = vi.fn()
      .mockResolvedValueOnce({ json: { summary: "same person likely", fact_ids: ["f1"] }, rawContent: "{}" })
      .mockResolvedValueOnce({ json: { summary: "different person likely", fact_ids: ["f2"] }, rawContent: "{}" });

    const { crossExamineCandidate } = await import("@/lib/inference/cross-examine");

    const result = await crossExamineCandidate({
      candidateId: "c1",
      mentionA: { document: "D1", role: null, displayName: "Maryam" },
      mentionB: { document: "D7", role: null, displayName: "Mariam" },
      ranking: { score: 50, label: "mixed", coverage: 0.5, conflicts: 3 },
      evidence: [
        { attributeType: "name", comparisonStatus: "agree", comparisonMethod: "token", details: {}, factA: { id: "f1", attributeType: "name", rawValue: "Maryam", sourceQuote: "Maryam", sourcePage: 1 }, factB: null },
        { attributeType: "dob", comparisonStatus: "conflict", comparisonMethod: "date", details: {}, factA: { id: "f2", attributeType: "dob", rawValue: "1990", sourceQuote: "1990", sourcePage: 1 }, factB: null },
      ],
    });

    expect(result.status).toBe("valid");
    expect(result.advocateSummary).toBe("same person likely");
    expect(result.prosecutorSummary).toBe("different person likely");
  });
});
```

- [ ] **Step 2: Run the inference test and verify it fails**

```bash
pnpm test tests/unit/cross-examine.test.ts
```

Expected: `FAIL` because `crossExamineCandidate` is not implemented.

- [ ] **Step 3: Implement `crossExamineCandidate`**

Use two parallel `chatJson` calls:

- Advocate system prompt: argue the match, cite only supporting facts.
- Prosecutor system prompt: challenge the match, cite only conflicting, missing, or not-comparable facts.

Both prompts must include:

- candidate label
- mention labels
- ranking score
- evidence groups
- allowed fact IDs
- explicit instruction not to invent facts

Validate both outputs before returning.

- [ ] **Step 4: Run the inference test and verify it passes**

```bash
pnpm test tests/unit/cross-examine.test.ts
```

Expected: `PASS`.

- [ ] **Step 5: Commit**

```bash
git add lib/inference/cross-examine.ts lib/inference/schemas.ts lib/inference/prompts.ts tests/unit/cross-examine.test.ts
git commit -m "add adversarial cross examination inference"
```

---

## Task 3: Add strict cross-examination grounding

**Files:**

- Create: `lib/reconciliation/cross-examination-grounding.ts`
- Test: `tests/unit/cross-examination-grounding.test.ts`

**Interfaces:**

- Produces:

```ts
export interface CrossExaminationGrounding {
  readonly advocateFactIds: ReadonlySet<string>;
  readonly prosecutorFactIds: ReadonlySet<string>;
}

export interface GroundedCrossExamination {
  readonly advocateSummary: string;
  readonly prosecutorSummary: string;
  readonly advocateFactIds: readonly string[];
  readonly prosecutorFactIds: readonly string[];
}

export type CrossExaminationGroundingResult =
  | { readonly valid: true; readonly crossExamination: GroundedCrossExamination }
  | { readonly valid: false; readonly reason: string };

export function validateCrossExamination(
  raw: unknown,
  grounding: CrossExaminationGrounding,
): CrossExaminationGroundingResult;
```

**Steps:**

- [ ] **Step 1: Write the failing grounding test**

```ts
import { describe, expect, it } from "vitest";
import { validateCrossExamination } from "@/lib/reconciliation/cross-examination-grounding";

const grounding = {
  advocateFactIds: new Set(["f1"]),
  prosecutorFactIds: new Set(["f2"]),
};

describe("validateCrossExamination", () => {
  it("accepts a valid advocate and prosecutor result", () => {
    const result = validateCrossExamination(
      {
        advocate_summary: "supports match",
        prosecutor_summary: "challenges match",
        advocate_fact_ids: ["f1"],
        prosecutor_fact_ids: ["f2"],
      },
      grounding,
    );

    expect(result.valid).toBe(true);
  });

  it("rejects an advocate that cites a prosecutor fact", () => {
    const result = validateCrossExamination(
      {
        advocate_summary: "supports match",
        prosecutor_summary: "challenges match",
        advocate_fact_ids: ["f2"],
        prosecutor_fact_ids: ["f2"],
      },
      grounding,
    );

    expect(result.valid).toBe(false);
  });
});
```

- [ ] **Step 2: Run the grounding test and verify it fails**

```bash
pnpm test tests/unit/cross-examination-grounding.test.ts
```

Expected: `FAIL` because the validator is not implemented.

- [ ] **Step 3: Implement the validator**

Reject:

- invalid schema
- empty summaries
- overly long summaries
- unknown fact IDs
- Advocate facts outside the supporting set
- Prosecutor facts outside the conflicting, missing, or not-comparable set
- duplicate fact IDs

- [ ] **Step 4: Run the grounding test and verify it passes**

```bash
pnpm test tests/unit/cross-examination-grounding.test.ts
```

Expected: `PASS`.

- [ ] **Step 5: Commit**

```bash
git add lib/reconciliation/cross-examination-grounding.ts tests/unit/cross-examination-grounding.test.ts
git commit -m "add cross examination grounding"
```

---

## Task 4: Add cross-examination data access

**Files:**

- Create: `lib/data/cross-examinations.ts`
- Test: `tests/integration/cross-examinations-data.test.ts`

**Interfaces:**

- Produces:

```ts
export interface CrossExaminationRecord {
  readonly id: string;
  readonly candidateId: string;
  readonly status: CrossExaminationStatus;
  readonly advocateSummary: string;
  readonly prosecutorSummary: string;
  readonly advocateFactIds: string[];
  readonly prosecutorFactIds: string[];
  readonly reason: string | null;
  readonly generatedAt: string;
  readonly modelId: string;
  readonly promptVersion: string;
  readonly schemaVersion: string;
}

export async function insertCrossExamination(
  client: TypedSupabaseClient,
  input: CrossExaminationInsert,
): Promise<CrossExaminationRecord>;

export async function listCrossExaminationsForCandidate(
  client: TypedSupabaseClient,
  candidateId: string,
): Promise<CrossExaminationRecord[]>;

export async function listCrossExaminationsForCase(
  client: TypedSupabaseClient,
  caseId: string,
): Promise<CrossExaminationRecord[]>;
```

**Steps:**

- [ ] **Step 1: Write the failing data access test**

```ts
import { describe, expect, it } from "vitest";

describe("cross examination data access", () => {
  it("inserts and lists cross examinations", async () => {
    const { insertCrossExamination, listCrossExaminationsForCandidate } =
      await import("@/lib/data/cross-examinations");

    const inserted = await insertCrossExamination(client, {
      candidate_match_id: "c1",
      status: "valid",
      advocate_summary: "supports match",
      prosecutor_summary: "challenges match",
      advocate_fact_ids: ["f1"],
      prosecutor_fact_ids: ["f2"],
      model_id: "accounts/fireworks/models/glm-5p3-flash",
      prompt_version: "cross_examination_v1",
      schema_version: "cross_examination_v1",
    });

    const rows = await listCrossExaminationsForCandidate(client, "c1");

    expect(rows.some((row) => row.id === inserted.id)).toBe(true);
  });
});
```

- [ ] **Step 2: Run the data access test and verify it fails**

```bash
pnpm test tests/integration/cross-examinations-data.test.ts
```

Expected: `FAIL` because the data access layer is not implemented.

- [ ] **Step 3: Implement the data access layer**

Use Supabase inserts and selects. Never update or delete a cross-examination row.

- [ ] **Step 4: Run the data access test and verify it passes**

```bash
pnpm test tests/integration/cross-examinations-data.test.ts
```

Expected: `PASS`.

- [ ] **Step 5: Commit**

```bash
git add lib/data/cross-examinations.ts tests/integration/cross-examinations-data.test.ts
git commit -m "add cross examination data access"
```

---

## Task 5: Add the cross-examination API route

**Files:**

- Create: `app/api/candidates/[candidateId]/cross-examine/route.ts`
- Test: `tests/integration/cross-examine-route.test.ts`

**Interfaces:**

- Consumes:
  - `crossExamineCandidate`
  - `insertCrossExamination`
  - `listCandidatesForCase`
  - `requireCandidateOwner`
- Produces:
  - `POST /api/candidates/[candidateId]/cross-examine`

**Steps:**

- [ ] **Step 1: Write the failing route test**

```ts
import { describe, expect, it } from "vitest";

describe("POST /api/candidates/:id/cross-examine", () => {
  it("returns a cross examination for the case owner", async () => {
    const response = await request("/api/candidates/c1/cross-examine", { method: "POST" });

    expect(response.status).toBe(200);
    expect(response.body.crossExamination.status).toBe("valid");
    expect(response.body.crossExamination.reason).toBeNull();
  });

  it("returns 404 for a non-owner", async () => {
    const response = await requestAsOtherUser("/api/candidates/c1/cross-examine", { method: "POST" });

    expect(response.status).toBe(404);
  });
});
```

- [ ] **Step 2: Run the route test and verify it fails**

```bash
pnpm test tests/integration/cross-examine-route.test.ts
```

Expected: `FAIL` because the route is not implemented.

- [ ] **Step 3: Implement the route**

1. Resolve the candidate and case.
2. Verify ownership.
3. Load deterministic evidence.
4. Run `crossExamineCandidate`.
5. Insert the result.
6. Return the cross-examination record.

- [ ] **Step 4: Run the route test and verify it passes**

```bash
pnpm test tests/integration/cross-examine-route.test.ts
```

Expected: `PASS`.

- [ ] **Step 5: Commit**

```bash
git add app/api/candidates/[candidateId]/cross-examine/route.ts tests/integration/cross-examine-route.test.ts
git commit -m "add cross examination api"
```

---

## Task 6: Add the courtroom UI

**Files:**

- Create: `components/workspace/cross-examination-panel.tsx`
- Modify: `components/workspace/candidate-detail.tsx`
- Test: `tests/unit/cross-examination-panel.test.tsx`

**Interfaces:**

- Consumes:
  - `POST /api/candidates/[candidateId]/cross-examine`
- Produces:
  - `<CrossExaminationPanel candidateId={} />`

**Steps:**

- [ ] **Step 1: Write the failing UI test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CrossExaminationPanel } from "@/components/workspace/cross-examination-panel";

describe("CrossExaminationPanel", () => {
  it("renders advocate and prosecutor columns", () => {
    render(<CrossExaminationPanel candidateId="c1" />);

    expect(screen.getByText("Advocate")).toBeInTheDocument();
    expect(screen.getByText("Prosecutor")).toBeInTheDocument();
    expect(screen.getByText("AI-generated adversarial review — not a decision.")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the UI test and verify it fails**

```bash
pnpm test tests/unit/cross-examination-panel.test.tsx
```

Expected: `FAIL` because the component is not implemented.

- [ ] **Step 3: Implement the panel**

The panel should:

- show a **Cross-examine** button
- call the API on click
- display Advocate and Prosecutor summaries side by side
- show cited fact chips
- label the result as AI-generated
- show rejection reasons when validation fails

- [ ] **Step 4: Run the UI test and verify it passes**

```bash
pnpm test tests/unit/cross-examination-panel.test.tsx
```

Expected: `PASS`.

- [ ] **Step 5: Commit**

```bash
git add components/workspace/cross-examination-panel.tsx components/workspace/candidate-detail.tsx tests/unit/cross-examination-panel.test.tsx
git commit -m "add adversarial courtroom ui"
```

---

## Task 7: Add the proof pack builder

**Files:**

- Create: `lib/proof-pack.ts`
- Test: `tests/unit/proof-pack.test.ts`

**Interfaces:**

- Produces:

```ts
export interface ProofPackInput {
  readonly caseRow: CaseRow;
  readonly documents: readonly DocumentRow[];
  readonly mentions: readonly {
    readonly mention: {
      readonly mention_key: string;
      readonly role_in_document: string | null;
      readonly display_name: string | null;
    };
    readonly facts: readonly {
      readonly id: string;
      readonly attribute_type: string;
      readonly raw_value: string;
      readonly normalized_value: string | null;
      readonly source_quote: string | null;
      readonly source_page: number | null;
    }[];
  }[];
  readonly candidates: readonly CandidateWithEvidence[];
  readonly crossExaminations: readonly CrossExaminationRecord[];
  readonly audit: readonly AuditEventItem[];
  readonly runs: readonly ProcessingRunRow[];
  readonly exportedAt: string;
}

export function buildProofPack(input: ProofPackInput): {
  readonly case: Record<string, unknown>;
  readonly documents: readonly DocumentRow[];
  readonly factLedger: readonly Record<string, unknown>[];
  readonly candidates: readonly Record<string, unknown>[];
  readonly crossExaminations: readonly CrossExaminationRecord[];
  readonly audit: readonly AuditEventItem[];
  readonly runs: readonly ProcessingRunRow[];
};

export function renderProofPackMarkdown(input: ProofPackInput): string;
```

**Steps:**

- [ ] **Step 1: Write the failing proof pack test**

```ts
import { describe, expect, it } from "vitest";
import { renderProofPackMarkdown } from "@/lib/proof-pack";

describe("renderProofPackMarkdown", () => {
  it("includes source, fact, comparison, AI review, human decision, and audit", () => {
    const markdown = renderProofPackMarkdown({
      caseRow: { id: "case1", title: "Synthetic demo" },
      documents: [{ id: "d1", filename: "D1.pdf" }],
      mentions: [{ mention: { mention_key: "m1", role_in_document: null, display_name: "Maryam" }, facts: [{ id: "f1", attribute_type: "name", raw_value: "Maryam", normalized_value: "maryam", source_quote: "Maryam", source_page: 1 }] }],
      candidates: [],
      crossExaminations: [],
      audit: [],
      runs: [],
      exportedAt: "2026-12-17T00:00:00Z",
    });

    expect(markdown).toContain("Proof pack");
    expect(markdown).toContain("Source documents");
    expect(markdown).toContain("Fact ledger");
    expect(markdown).toContain("Human review decisions");
    expect(markdown).toContain("Audit trail");
  });
});
```

- [ ] **Step 2: Run the proof pack test and verify it fails**

```bash
pnpm test tests/unit/proof-pack.test.ts
```

Expected: `FAIL` because the proof pack is not implemented.

- [ ] **Step 3: Implement the proof pack builder**

The Markdown export must include:

- `# IdentityGraph proof pack`
- Case metadata
- Source documents
- Fact ledger with raw and normalized values
- Candidate comparisons
- Adversarial review summaries
- Human decisions
- Audit trail
- Model and pipeline metadata
- Clear label: `Audit artifact — not a legal filing`

- [ ] **Step 4: Run the proof pack test and verify it passes**

```bash
pnpm test tests/unit/proof-pack.test.ts
```

Expected: `PASS`.

- [ ] **Step 5: Commit**

```bash
git add lib/proof-pack.ts tests/unit/proof-pack.test.ts
git commit -m "add filing grade proof pack"
```

---

## Task 8: Add the proof pack API route and workspace action

**Files:**

- Create: `app/api/cases/[caseId]/proof-pack/route.ts`
- Modify: `components/workspace/case-workspace.tsx`
- Test: `tests/integration/proof-pack-route.test.ts`

**Interfaces:**

- Produces:
  - `GET /api/cases/[caseId]/proof-pack?format=md|json`
  - Workspace export button

**Steps:**

- [ ] **Step 1: Write the failing route test**

```ts
import { describe, expect, it } from "vitest";

describe("GET /api/cases/:id/proof-pack", () => {
  it("returns markdown for the case owner", async () => {
    const response = await request("/api/cases/case1/proof-pack?format=md");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/markdown");
  });

  it("returns json for the case owner", async () => {
    const response = await request("/api/cases/case1/proof-pack?format=json");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
  });

  it("returns 404 for a non-owner", async () => {
    const response = await requestAsOtherUser("/api/cases/case1/proof-pack?format=md");

    expect(response.status).toBe(404);
  });
});
```

- [ ] **Step 2: Run the route test and verify it fails**

```bash
pnpm test tests/integration/proof-pack-route.test.ts
```

Expected: `FAIL` because the route is not implemented.

- [ ] **Step 3: Implement the route and UI action**

1. Verify case ownership.
2. Load all case data.
3. Build the proof pack.
4. Return Markdown or JSON.
5. Add an **Export proof pack** button to the case workspace.

- [ ] **Step 4: Run the route test and verify it passes**

```bash
pnpm test tests/integration/proof-pack-route.test.ts
```

Expected: `PASS`.

- [ ] **Step 5: Commit**

```bash
git add app/api/cases/[caseId]/proof-pack/route.ts components/workspace/case-workspace.tsx tests/integration/proof-pack-route.test.ts
git commit -m "add proof pack export"
```

---

## Task 9: Update the demo script and submission docs

**Files:**

- Modify: `plans/demo-script.md`
- Modify: `README.md`
- Modify: `plans/submission-checklist.md`

**Steps:**

- [ ] **Step 1: Rewrite the 2-minute demo beat sheet**

Use this order:

1. Problem
2. Upload 8 synthetic documents
3. Run concurrent extraction
4. Open D1 ↔ D7
5. Click **Cross-examine**
6. Prosecutor catches the lookalike conflict
7. Human rejects
8. Export proof pack
9. Show audit trail
10. Close with the safety line

- [ ] **Step 2: Update the README**

Add:

- Adversarial Identity Courtroom
- Filing-Grade Proof Pack
- New API routes
- New export format
- New demo moment

- [ ] **Step 3: Update the submission checklist**

Add proof that:

- Cross-examination works end to end
- Proof pack export works
- Tests pass
- Demo fits within two minutes
- Nexus usage is visible

- [ ] **Step 4: Run the full verification suite**

```bash
pnpm typecheck && pnpm test && pnpm build
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add plans/demo-script.md README.md plans/submission-checklist.md
git commit -m "document adversarial courtroom and proof pack demo"
```

---

## Task 10: End-to-end smoke test

**Files:**

- Modify: `tests/e2e/courtroom-proof-pack.spec.ts`

**Steps:**

- [ ] **Step 1: Write the failing E2E test**

```ts
test("reviewer cross-examines and exports a proof pack", async ({ page }) => {
  await page.goto("/cases");
  await page.getByRole("button", { name: "Load synthetic demo case" }).click();
  await page.getByRole("button", { name: "Run analysis" }).click();
  await page.getByRole("tab", { name: "Candidates" }).click();
  await page.getByRole("button", { name: "Cross-examine" }).first().click();
  await expect(page.getByText("Prosecutor")).toBeVisible();
  await page.getByRole("button", { name: "Reject" }).first().click();
  await page.getByRole("button", { name: "Export proof pack" }).click();
  await expect(page.getByText("IdentityGraph proof pack")).toBeVisible();
});
```

- [ ] **Step 2: Run the E2E test and verify it fails**

```bash
pnpm e2e
```

Expected: `FAIL` until the feature is implemented.

- [ ] **Step 3: Make the E2E test pass**

- [ ] **Step 4: Run the full suite again**

```bash
pnpm typecheck && pnpm test && pnpm e2e && pnpm build
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/courtroom-proof-pack.spec.ts
git commit -m "add courtroom proof pack e2e"
```
