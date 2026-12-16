# Phase 4 — Grounded Explanations, Evidence Graph & Human Review UI

**Status:** ☐ pending
**Est. effort:** ~6 h (+ E2E/accessibility pass)
**Depends on:** Phase 3 gate (G3) passed
**Skills to load first:** `shadcn`, `react-flow`, `vercel-composition-patterns`, `web-design-guidelines`, `vercel-react-best-practices`, `no-ai-slop`, `superpowers:test-driven-development`
**Requirements covered:** FR-07 (grounded explanation), FR-08 (evidence graph), FR-09 (review actions), FR-10 (audit trail), FR-13 (export, P1), TDD §11, §13, §16

---

## 1. Goal

A reviewer can open a processed case, see the evidence graph and candidate list,
select a candidate, read side-by-side raw/normalized values with quotes and page
numbers, see the transparent ranking breakdown and conflicts, read a validated
AI-generated summary, and **accept / reject / defer** the link with an optional
note. Every decision is appended to the audit trail. Explanations can only cite
fact IDs supplied to the model — hallucinated citations are rejected and the
deterministic comparison remains visible.

## 2. Prerequisites

- G3 green: 28 candidates + evidence persisted for the demo case.
- `@xyflow/react` installed; `components/ui/*` inspected (base-ui conventions).

## 3. Deliverables

### 3.1 Explanation pipeline

| File | Contents |
|---|---|
| `lib/inference/prompts.ts` (extend) | `EXPLAIN_PROMPT_VERSION="explain_v1"`; `EXPLANATION_SYSTEM_PROMPT` (TDD App. A wording + Contracts §7.2 rules); `buildExplanationUserMessage(payload)` |
| `lib/inference/schemas.ts` (extend) | Zod + JSON Schema `explanation_schema_v1` (Contracts §7.2) |
| `lib/reconciliation/explain-grounding.ts` | `validateExplanation(raw, { allowedFactIds, supportingFactIds, conflictingFactIds })` → `{ valid: true, … } \| { valid: false, reason }` per Contracts §7.2 (id membership, group membership, length caps) |
| `lib/inference/explain.ts` | `explainCandidate(candidate, evidence, factsById)` → builds payload **only** with allowed fields (no document text beyond supplied excerpts) → `chatJson` → Zod → grounding validation → `{ status: "valid" \| "rejected", summary, factIds }`; never throws into the run (returns `not_generated` on model failure) |
| `lib/pipeline/explain-run.ts` | `runExplanations(admin, caseId)` (replaces P2 stub): load candidates needing explanation (`explanation_status != "valid"` or reset) → `mapWithConcurrency(…, EXPLANATION_CONCURRENCY=3)` → update `candidate_matches` (`explanation`, `explanation_fact_ids`, `explanation_status`); returns `{ explanationsValid }` |

### 3.2 Review state machine & audit

- `lib/review.ts` — `REVIEW_STATUSES`, `REVIEW_ACTIONS`, `nextStatus(current, action)`
  per Contracts §12 (throws `NO_OP_TRANSITION` when target === current;
  `reopened` only from non-`needs_review`), `applyReviewAction(admin, { candidateId,
  actor: { id, email }, action, note })`: load candidate + case (verify owner
  earlier in route) → compute transition → update `candidate_matches.review_status`
  → insert `review_events` (`actor_id`, `actor_email`, `action`, `note`,
  `previous_status`, `new_status`) → `case_events` `review_<action>`; returns
  `{ candidate, event }`. Append-only: no updates/deletes of events anywhere.

### 3.3 API routes (Contracts §10)

- `app/api/cases/[caseId]/candidates/route.ts` — `GET`: candidates ordered by
  `ranking_score desc` with evidence, mention A/B (display name, role, document
  filename), and per-candidate review events.
- `app/api/candidates/[candidateId]/review/route.ts` — `POST` `{ action, note? }`
  → `requireUser` → candidate→case ownership → `applyReviewAction` → `{ candidate, event }`;
  409 `NO_OP_TRANSITION`; 400 invalid action/note.
- `app/api/candidates/[candidateId]/explain/route.ts` — `POST`: regenerate a
  grounded explanation for one candidate (owner only) → `{ candidate }`.
- `app/api/cases/[caseId]/audit/route.ts` — `GET`: merged chronological timeline
  from `case_events` + `review_events` (with candidate labels).
- `app/api/cases/[caseId]/export/route.ts` — `GET ?format=json|md`: case,
  documents, mentions+facts, candidates+evidence+decisions, audit summary. JSON
  attachment or Markdown; no answer-key data, no secrets.

### 3.4 Workspace UI (`components/workspace/`, `app/(app)/cases/[caseId]/page.tsx`)

Layout per PRD §13.1 / TDD §13: left rail · center canvas (tabs) · right panel.

| Component | Responsibility |
|---|---|
| `case-workspace.tsx` (`"use client"`) | Holds selection state (`selectedCandidateId`, `selectedMentionId`, `tab`), receives serialized server data; wires refresh after mutations (`router.refresh()`) |
| `document-rail.tsx` (extend) | Case nav, documents + status badges, process controls, **run history** (mode, status, duration, model, concurrency — FR-12), delete-case entry |
| `process-controls.tsx` (extend) | Disable during run; show live SSE progress + run summary |
| `evidence-graph.tsx` | `@xyflow/react` (`@xyflow/react/dist/style.css`): **document nodes** and **person-mention nodes**; **candidate edges** with status label + icon; deterministic layout (documents column → mentions; fixed positions from index); edge click → select candidate; node click → highlight doc/facts; legend: "Edges are provisional hypotheses until reviewed — not verified identities"; status filter chips (all / needs review / accepted / rejected / deferred); `fitView`; min-height container |
| `candidate-table.tsx` | Sortable table: documents, score ("Match ranking score"), label, conflicts, review status; row click selects candidate |
| `candidate-detail.tsx` | Right panel: both docs + roles; attribute comparison table; score + breakdown bars (weights, earned, coverage, conflicts); missing/conflict callouts; **"AI-generated summary"** block with cited fact chips + unresolved questions (or "No validated AI summary — deterministic results shown"); review controls; per-candidate event history |
| `attribute-comparison.tsx` | One row per group (name, dob, document_id, place, relationship): raw A / raw B, normalized A / normalized B (if present), state badge + method, source quote + page for both facts, conflict/missing styling with text + icon |
| `review-controls.tsx` | Accept / Reject / Defer buttons + optional note textarea (≤1000) + Reopen when decided; pending states; errors via toast (`components/ui/toast` → `useToastManager`) |
| `audit-timeline.tsx` | Chronological case events + review events (actor email, action, previous→new, note, timestamp) |
| `state-badge.tsx` | Status + comparison-state badges: text + icon + colour (never colour alone) |
| `labels.ts` (`lib/labels.ts`) | Human labels: `possible_equivalent` → "Possible equivalent", `high_support_needs_review` → "High support — needs review", etc.; score label "Match ranking score" (never "confidence") |

Copy rules (checked by grep in the gate): no "confidence", "probability",
"verified identity" in user-facing strings; synthetic banner stays visible;
accept action copy says "Record human decision — does not verify identity".

### 3.5 Tests

- `tests/unit/explain-grounding.test.ts` — valid explanation passes; unknown
  fact id → rejected; supporting id belonging to a conflict group → rejected;
  conflicting id from an agree group → rejected; over-length → rejected.
- `tests/unit/review-state.test.ts` — every allowed transition; same-state →
  `NO_OP_TRANSITION`; reopen rules; decision change allowed and produces a new
  event (append-only).
- `tests/integration/review-audit.test.ts` — fake repo: status update + event
  fields (`previous_status`, `new_status`, `actor_id`, `actor_email`, `note`) +
  `case_events` row; events listed chronologically; no update/delete path exists.
- `tests/integration/explain-run.test.ts` — mocked inference: invalid citation →
  `explanation_status="rejected"`, `explanation=null`; model error →
  `not_generated` (run still succeeds); valid → stored with fact ids; concurrency ≤ 3.
- `playwright.config.ts` — `testDir: "tests/e2e"`, `webServer: { command: "pnpm dev", url: "http://localhost:3000" }`, `baseURL`, trace on first retry.
- `tests/e2e/auth.spec.ts` — guest redirected to `/login`; signup → `/cases`;
  signout → `/login`; signin again → cases visible.
- `tests/e2e/demo-case.spec.ts` — full demo path: signup (unique email) → Load
  synthetic demo case → 8 docs → Run analysis (concurrent) → wait for completion
  → graph shows candidate edges → select D1–D2 candidate → verify states
  (`possible_equivalent`/`agree`), quotes + page, score, AI summary label →
  **Accept** → select D7 candidate (e.g. D1–D7) → verify conflict badges →
  **Reject** with note → select D5–D8 → verify relationship conflict →
  **Defer** with note → Audit timeline shows 3 events with actor → reload page →
  decisions persisted → synthetic banner visible → raw Persian value visible on D2.

## 4. Implementation order

1. Grounding validator + tests; explanation schema/prompt/`explain.ts`; explain-run + tests.
2. `lib/review.ts` + tests; review/explain/candidates/audit/export routes.
3. `labels.ts` + `state-badge.tsx`.
4. `evidence-graph.tsx` (first: static nodes/edges from server data; then interactions).
5. `candidate-detail.tsx` + `attribute-comparison.tsx` + `review-controls.tsx`.
6. `candidate-table.tsx`, `audit-timeline.tsx`, run history; wire `case-workspace.tsx`.
7. Playwright config + E2E specs; accessibility/copy audit (load `web-design-guidelines`).
8. Gate run; evidence file; screenshots saved under `plans/evidence/screens/`.

## 5. Verification & Evidence Gate (G4)

```bash
pnpm typecheck
pnpm test:unit
pnpm test:integration
pnpm e2e                     # against pnpm dev + real Supabase + real Fireworks
grep -rniE "confidence|verified identity" app components lib --include='*.tsx' --include='*.ts' | grep -vE "never|not |no |without|provisional|forbid" || true
```

Gate criteria (evidence in `plans/evidence/phase-04-gate.md`):

- [ ] Grounding + review + explain-run tests green.
- [ ] E2E spec passes end to end; screenshots attached (graph, detail panel with
      accepted link, conflict lookalike rejected, audit timeline).
- [ ] Graph: document + mention nodes, candidate edges with status labels; edge
      click selects candidate; legend explains hypotheses; no verified-identity wording.
- [ ] Detail panel shows raw + normalized values, state + method, quote + page,
      score breakdown, conflicts, AI summary label, review controls.
- [ ] Accept/reject/defer + note → audit timeline shows actor, timestamps,
      previous→new; persists after reload; re-running reconciliation keeps
      `review_status` (and event history).
- [ ] Export JSON/Markdown returns the case without secrets or answer-key data.
- [ ] Copy grep clean; colour is never the only state signal.

## 6. Exit checklist

- [ ] All deliverables exist with paths above
- [ ] No explanation can be shown with a citation outside the candidate's facts
- [ ] No UI path creates or labels a "verified identity"
- [ ] Gate file + screenshots written; status in `plans/README.md` ticked

## 7. Not in this phase

Evaluation metrics + benchmark scripts (P5), deployment (P6).

## 8. Pitfalls

- Base-ui/shadcn v4 components: check `components/ui/*` props (`render`,
  `TabsPrimitive.Tab/Panel`) before use; `Toaster` + `useToastManager` come from
  `components/ui/toast.tsx` (not sonner).
- React Flow: client component only; import `@xyflow/react/dist/style.css`;
  container must have explicit height; memoize `nodeTypes`/`edgeTypes` outside
  component; compute positions deterministically (no random layout) so
  screenshots/E2E are stable; call `fitView` after nodes load.
- Server → client serialization: pass plain JSON only (no `Date` objects — ISO
  strings; no functions).
- After a review mutation, refresh server data (`router.refresh()`); keep
  selection state stable.
- Never render raw model text without the "AI-generated summary" label; when
  `explanation_status === "rejected"` show deterministic results only.
- Playwright: unique email per run (`demo+<timestamp>@example.test`); Supabase
  auth cookies work with default `baseURL`; wait on explicit UI states, not
  timeouts.
- E2E hits real Fireworks (small cost, ~8 extractions + 28 explanations per
  run) — acceptable for the demo; keep runs purposeful.
