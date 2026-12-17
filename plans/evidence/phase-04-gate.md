# Phase 4 Gate — Grounded Explanations, Evidence Graph & Human Review UI

**Date:** 16 December 2026
**Status:** ◐ in progress — static gates green in the build sandbox; live UI/E2E gate pending user terminal.
**Plan:** [`plans/phase-04-explanation-graph-review-ui.md`](../phase-04-explanation-graph-review-ui.md)

---

## 1. Deliverables (all present)

### Explanation pipeline
- `lib/inference/schemas.ts` — `EXPLANATION_JSON_SCHEMA` (`explanation_schema_v1`) + tolerant `explanationResultSchema`
- `lib/inference/prompts.ts` — `EXPLANATION_SYSTEM_PROMPT` (TDD App. A + grounding rules) + `buildExplanationUserContent`
- `lib/reconciliation/explain-grounding.ts` — `validateExplanation`: schema, length caps, unknown-fact-ID rejection, supporting/conflicting group membership
- `lib/inference/explain.ts` — `explainCandidate`: grounded payload (mention labels, ranking summary, per-group states + excerpts, allowed/supporting/conflicting ID sets) → `chatJson` → grounding → `valid | rejected | not_generated` (never throws)
- `lib/pipeline/explain-run.ts` — real `runExplanations` (replaces Phase 2 stub): loads candidates needing explanation, bounded concurrency `EXPLANATION_CONCURRENCY=3`, stores `explanation`, `explanation_fact_ids`, `explanation_status`; `regenerateCandidateExplanation` for the single-candidate endpoint
- `lib/reconciliation/breakdown.ts` — safe reader for the stored `ranking_breakdown` jsonb

### Review, audit, export
- `lib/review.ts` — state machine (`nextReviewStatus`, `NO_OP_TRANSITION`), `ReviewStore` boundary + Supabase impl, `applyReviewAction` (update status → append `review_events` → append `case_events`)
- `lib/data/candidates.ts` — `listCandidatesForCase` (candidates + evidence + mention summaries with facts + review events)
- `lib/data/audit.ts` — `listAuditEvents` (case_events ∪ review_events, chronological)
- `lib/data/runs.ts` — `listRuns`
- `lib/labels.ts` — human labels (comparison states, review labels/statuses/actions, attribute groups, short doc labels); copy rule compliant
- `lib/export.ts` — `renderCaseMarkdown` (no secrets, no answer key)

### API routes
- `GET /api/cases/[caseId]/candidates`
- `POST /api/candidates/[candidateId]/review` (409 `NO_OP_TRANSITION`; RLS visibility check before admin write)
- `POST /api/candidates/[candidateId]/explain`
- `GET /api/cases/[caseId]/audit`
- `GET /api/cases/[caseId]/export?format=json|md`

### Workspace UI
- `components/workspace/state-badge.tsx` — extended: `ComparisonStateBadge`, `ReviewStatusBadge`, `ReviewLabelBadge` (text + icon + colour)
- `components/workspace/evidence-graph.tsx` — React Flow v13: document + mention nodes (deterministic circular layout), candidate edges (colour = review status, width = score, dashed = conflicting), doc→mention source links, score labels, review-status filter chips, legend, edge click selects candidate
- `components/workspace/candidate-table.tsx` — sortable table (pair, match ranking score, evidence label, conflicts, review status); row button selects candidate
- `components/workspace/candidate-detail.tsx` — provisional-hypothesis header, score + coverage + conflicts, transparent score breakdown bars, conflict alert, attribute comparison, **AI-generated summary** (labelled, cited fact chips, rejected/not-generated states, Generate/Regenerate), review controls, review history
- `components/workspace/attribute-comparison.tsx` — per-group raw values, normalized values, quotes + page, approximate-locator note, state + method + reason
- `components/workspace/review-controls.tsx` — Accept / Reject / Defer / Reopen + note, toast + `router.refresh()`
- `components/workspace/audit-timeline.tsx` — human-readable chronological timeline (runs, uploads, review decisions with actor + note)
- `components/workspace/run-history.tsx` — mode, status, duration, counts, model, versions per run
- `components/workspace/case-workspace.tsx` — 3-column workspace orchestrator (left rail + tabs + detail panel)
- `app/(app)/cases/[caseId]/page.tsx` — loads case, documents, mentions, candidates, runs, audit; adds Export JSON / Markdown links

### Tests & E2E scaffolding
- `tests/unit/explain-grounding.test.ts` (7)
- `tests/unit/review-state.test.ts` (4)
- `tests/integration/review-audit.test.ts` (5 — in-memory store: accept, decision change appends, no-op, not found, reopen)
- `tests/integration/explain-run.test.ts` (4 — skip valid, rejected/not_generated isolation, concurrency ≤ 3, input mapping)
- `playwright.config.ts` (chromium, single worker, webServer `pnpm dev`, 300 s timeout)
- `tests/e2e/auth.spec.ts`, `tests/e2e/demo-case.spec.ts` (full demo path incl. accept/reject/defer + audit + reload persistence)
- `package.json`: `e2e` script

---

## 2. Static gate results (sandbox)

| Command | Result |
|---|---|
| `pnpm typecheck` | ✅ exit 0 |
| `pnpm lint` | ✅ 0 errors, 0 warnings |
| `pnpm test` | ✅ **23 files, 164/164 tests passed** (unit 112, integration 52) |

Copy audit (`grep -rniE "confidence|verified identity|probability" app components lib`):
only negations remain ("not a probability", "never … confidence", "does not verify identity") — no user-facing confidence/verified-identity claim.

---

## 3. Pending live gate checklist (user terminal)

```bash
pnpm dev
pnpm exec playwright install chromium   # first time only
pnpm e2e                                # starts/uses dev server on :3000
```

Manual smoke on the existing demo case (already processed → 28 candidates):

- [ ] Workspace shows 3 columns: left rail (Analysis, Documents, Run history) · centre tabs · right candidate panel
- [ ] **Evidence graph**: 16 nodes (8 documents + 8 mentions), 36 edges (28 candidate + 8 source links); edges coloured by review status; dashed = conflicting; filter chips work; clicking an edge opens the candidate panel
- [ ] **Candidates** tab: 28 rows sorted by score; select **D1 ↔ D2** → score ≈ 81.3, `Possible equivalent` (name), `Agrees` (DOB, place), quotes + page numbers, normalized values, score breakdown bars, **AI-generated summary** block with cited fact chips
- [ ] Click **Accept** (optional note) → toast, status badge becomes "Accepted by reviewer", review history shows the event
- [ ] Select **D1 ↔ D7** → 3 conflicts alert → **Reject** with note → status updates
- [ ] Select **D5 ↔ D8** → relationship conflict → **Defer** with note → status updates
- [ ] **Audit timeline** tab lists run/document events + the three review decisions with actor email, timestamp and notes
- [ ] Reload → decisions persisted (accepted / rejected / deferred visible in table + graph edge colours)
- [ ] Export JSON / Export Markdown download (no secrets, no answer key)
- [ ] "Regenerate summary" works (or reports rejection gracefully without hiding deterministic results)
- [ ] `pnpm e2e` passes both specs

---

## 4. Deviations from the phase document

| # | Deviation | Rationale |
|---|---|---|
| 1 | Added `POST /api/candidates/[candidateId]/explain` + `regenerateCandidateExplanation` | Lets a reviewer regenerate a missing/rejected AI summary for one candidate |
| 2 | `lib/reconciliation/breakdown.ts` safe reader added | UI + explanation payload read the stored `ranking_breakdown` jsonb without `any` casts |
| 3 | Graph layout is a deterministic circle (documents on the outer ring, mentions inner) | Stable screenshots/E2E, no random layout; React Flow v13 |
| 4 | E2E selects candidates via the Candidates table (graph edge count asserted separately) | SVG edge clicks are less stable than table rows in headless Chromium |
| 5 | `lib/export.ts` renders Markdown; JSON export composed in the route | Keeps the formatter pure/testable |

---

## 5. Fix log (live E2E feedback)

### 17 Dec 2026 — `demo-case.spec.ts` timed out waiting for the `D1 ↔ D7` row

**Root cause:** candidate pair labels follow the canonical mention order
(`mention_a_id < mention_b_id`, UUID order), which is arbitrary relative to
document labels. In that run the D1/D7 pair was stored as `D7 ↔ D1`, so the E2E
locator `/D1 ↔ D7/` never matched. The app is correct — the test was
order-sensitive.

**Fix:** E2E now uses a `pairPattern(a, b)` helper matching either order
(`D1 ↔ D7|D7 ↔ D1`) for table rows and audit-timeline titles.

**Also addressed from the same run:**
- `[explanation] grounding rejected … reason: "summary_length"` — one model
  summary exceeded the 400-char cap. Validator cap relaxed to 600 chars
  (`MAX_SUMMARY_LENGTH`), prompt now asks for a summary ≤ 300 chars. (A rejected
  summary is handled gracefully: deterministic results remain, "Regenerate
  summary" retries.)
- Base UI warning `A component that acts as a button expected a native <button>`
  from the document rail's "Open" action → replaced `Button render={<Link/>}`
  with a `Link` styled via `buttonVariants`.
- Suite re-verified: **23 files, 164/164**, typecheck + lint clean.

### 17 Dec 2026 — second E2E run: audit timeline showed duplicate review entries; explanation correction retry added

**Observed:** the demo E2E got through load → run → accept D1↔D2 → reject D1↔D7
→ defer D5↔D8, then failed on the audit-timeline assertion with a strict-mode
violation: `Review: Accepted — D2 ↔ D1` resolved to **2 elements**.

**Root cause:** `listAuditEvents` merged `case_events` and `review_events`; each
review decision exists in both (`review_accepted` case event mirrors the
`review_events` row), so the timeline rendered every decision twice.

**Fix:**
- `lib/data/audit.ts`: `case_events` entries whose `event_type` starts with
  `review_` are skipped — `review_events` is the authoritative decision record
  (actor email, note, previous/new status). Each decision now appears once.
- `lib/inference/explain.ts`: when grounding validation fails (the run logged two
  `unknown_fact_id` rejections), one **corrective retry** is made — the rejected
  answer is appended as an assistant message plus a correction listing the
  allowed/supporting/conflicting fact IDs. Still-invalid answers remain
  `rejected`; model failures remain `not_generated`.
- New `tests/integration/explain-candidate.test.ts` (4 tests: first-attempt valid,
  corrective retry recovers, still-invalid → rejected, model failure →
  not_generated). Suite: **24 files, 168/168**; typecheck + lint clean.

---

## 6. Live gate closure (17 Dec 2026)

`pnpm e2e` — **2 passed (1.9 m)**:
- `tests/e2e/auth.spec.ts` ✓ (guest redirect, signup, sign out, sign in)
- `tests/e2e/demo-case.spec.ts` ✓ (load demo case → 8 documents → run analysis → 8/0 → graph 16 nodes / 36 edges → accept D1↔D2 → reject D1↔D7 with note → defer D5↔D8 with note → audit timeline shows all three decisions with notes → reload persists)

**Phase 4: DONE.**
