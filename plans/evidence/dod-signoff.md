# Definition of Done — Sign-off

**Date:** 17 December 2026
**Reference:** `docs/02-product-requirements.md` §20 / `docs/03-technical-design.md` §20

| # | DoD item | Status | Evidence |
|---|---|---|---|
| 1 | Eight-document synthetic case processed end to end | ✅ | Live run 8/8 completed (UI summary); Playwright `demo-case.spec.ts`; `plans/evidence/eval-report.json` |
| 2 | Every accepted fact retains raw value + source evidence | ✅ | Live fact dump (`raw_value`, `source_page`, `source_quote`, locator); eval provenance valid rate 100%; `tests/integration/extraction-schema.test.ts` |
| 3 | At least one tested calendar conversion and several name variants handled | ✅ | `tests/unit/dates.test.ts` (1 Farvardin 1369 → 1990-03-21, 1,116-point round-trip), `tests/unit/names.test.ts` (5 rules); eval 100% recall on `dob` / `name` / `alias` |
| 4 | Plausible lookalike record surfaced as conflict and not automatically linked | ✅ | Matrix test (7/7 D7 pairs `conflicting_evidence`); eval lookalike false positives 0/7; E2E rejects D1↔D7 with note |
| 5 | Candidate ranking deterministic, transparent, not called identity confidence | ✅ | `tests/unit/scoring.test.ts`, `reconciliation-matrix.test.ts` (28/28 labels, two snapshots), breakdown UI + copy audit (`not a probability of identity`) |
| 6 | Graph and comparison panel show candidate links and source evidence | ✅ | `evidence-graph.tsx` (16 nodes / 36 edges in E2E), `candidate-detail.tsx` (raw/normalized values, quotes, page, breakdown, AI summary), `attribute-comparison.tsx` |
| 7 | Human accept/reject/defer actions recorded in an append-only audit trail | ✅ | `tests/integration/review-audit.test.ts`; E2E accept → reject → defer → audit timeline → reload persistence; `review_events` has no UPDATE/DELETE policies |
| 8 | One document can fail without aborting the case | ✅ | `tests/integration/pipeline-run.test.ts` (failure isolation → run `partial`; per-doc error state + actionable message) |
| 9 | Selected open-weight model explicitly pinned through Nexus with no closed fallback | ✅ | `FIREWORKS_MODEL_ID=accounts/fireworks/models/glm-5p3-flash`; `parseServerEnv` rejects `auto` (`tests/unit/env.test.ts`); run metadata + eval meta record the model id; README discloses |
| 10 | Sequential and concurrent benchmarks recorded on the same fixture set | ✅ | `pnpm bench` → `plans/evidence/bench-report.json`: sequential 29,646 ms vs concurrent (limit 4) 9,995 ms → observed speedup **2.97×**, same model/prompt, warm-up excluded |
| 11 | App clearly warns against uploading real client records | ✅ | Persistent synthetic banner (`components/app-shell.tsx`); asserted in `tests/e2e/auth.spec.ts`; login/signup copy |
| 12 | Judge can understand the use case and limitations from the demo alone | ⏳ | `plans/demo-script.md` ready; pending recording of the 2-minute HackerSquad video |

**Summary:** 11/12 items verified with evidence; 1 item pending the user (record the 2-minute demo video — `plans/demo-script.md` ready).
