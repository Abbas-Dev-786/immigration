# Traceability Matrix

Every requirement → the phase that implements it → the evidence that proves it.
Evidence paths are relative to the repo root; gate files are created during
execution under `plans/evidence/`.

---

## 1. Functional requirements (`docs/02-product-requirements.md` §6)

| FR | Requirement | Phase | Implementation artifacts | Verification evidence |
|---|---|---|---|---|
| FR-01 | Case creation: unique id, appears in user's case list, synthetic/demo labelling | 1 | `app/api/cases/route.ts`, `lib/data/cases.ts`, `components/cases/create-case-dialog.tsx`, `components/app-shell.tsx` banner | `plans/evidence/phase-01-gate.md` smoke; E2E `auth.spec.ts` |
| FR-02 | Document upload: bounded files, size/page limits, reject unsupported, no ZIP/executables, duplicate detection, status display | 1–2 | `lib/validation/files.ts`, `lib/ingestion/validate.ts`, `app/api/cases/[caseId]/documents/route.ts`, `document-rail.tsx` | `tests/unit/file-validation.test.ts`; P1/P2 gate smoke |
| FR-03 | Extraction via pinned open-weight model via Nexus; attributes name/alias/dob/document_id/place/relationship; provenance (doc, page, quote, raw, type, status); JSON-schema validation; failure isolation; inspect facts | 2 | `lib/inference/{fireworks,prompts,schemas,extract}.ts`, `lib/ingestion/*`, `lib/pipeline/{run,persist}.ts`, `app/api/cases/[caseId]/mentions/route.ts` | `tests/integration/fireworks-adapter.test.ts`, `extraction-schema.test.ts`, `pipeline-run.test.ts`; live smoke D1/D2/D7 + 8/8 run in `phase-02-gate.md` |
| FR-04 | Deterministic normalization: Unicode/whitespace, case folding, punctuation/diacritics, name-order/transliteration variants, supported calendar conversion, partial dates never inferred; raw immutable; method+version recorded | 3 | `lib/normalization/{text,transliteration,dates,names,identifiers,places,relationships,index}.ts` | `tests/unit/text-normalization.test.ts`, `transliteration.test.ts`, `dates.test.ts`, `names.test.ts`; `phase-03-gate.md` |
| FR-05 | Candidate match generation: cross-document mentions, deterministic, candidate IDs + attribute results, retains unresolved/non-matching, name-only cannot be strong | 3 | `lib/reconciliation/{candidates,compare}.ts`, DB `candidate_matches`/`match_evidence` | `tests/unit/reconciliation-matrix.test.ts`; `tests/integration/reconciliation-persist.test.ts`; live 28 candidates in `phase-03-gate.md` |
| FR-06 | Evidence comparison & ranking: 5 states, transparent priority score (never "confidence"), missing ≠ conflict, conflicts visible, traceable breakdown | 3–4 | `lib/reconciliation/{config,compare,score}.ts`, `lib/labels.ts`, `components/workspace/attribute-comparison.tsx` | `tests/unit/scoring.test.ts`, matrix test (28/28 labels); copy grep in `phase-04-gate.md` |
| FR-07 | Evidence-grounded explanation: cites only supplied fact IDs, server validates citations, unsupported claims removed/downgraded, model vs deterministic distinguished, says when insufficient | 4 | `lib/inference/{prompts,schemas,explain}.ts`, `lib/reconciliation/explain-grounding.ts`, `lib/pipeline/explain-run.ts`, `candidate-detail.tsx` | `tests/unit/explain-grounding.test.ts`, `tests/integration/explain-run.test.ts`; E2E "AI-generated summary" assertion |
| FR-08 | Evidence graph: document + mention nodes, candidate edges, conflict/unresolved distinguishable, selecting edge opens panel, fact → source, no verified-identity implication | 4 | `components/workspace/evidence-graph.tsx`, `case-workspace.tsx` | E2E graph assertions + screenshots in `phase-04-gate.md` |
| FR-09 | Human review: explicit accept/reject/defer, records reviewer/timestamp/prior+new state/note, rejected/deferred inspectable, accept ≠ verified identity | 4 | `lib/review.ts`, `app/api/candidates/[candidateId]/review/route.ts`, `review-controls.tsx` | `tests/unit/review-state.test.ts`, `tests/integration/review-audit.test.ts`; E2E accept/reject/defer + reload persistence |
| FR-10 | Audit trail: chronological history of runs + review actions, model/config recorded, decisions appended not overwritten | 1, 2, 4 | `lib/audit.ts`, `case_events`, `review_events` (no UPDATE/DELETE policies), `app/api/cases/[caseId]/audit/route.ts`, `audit-timeline.tsx` | `tests/integration/review-audit.test.ts`; E2E audit timeline; migration inspection |
| FR-11 | Processing progress & failures: queued/processing/completed/failed/needs_review, retry failed doc without reprocessing successful, actionable errors | 2 | `lib/pipeline/{run,concurrency}.ts`, `app/api/cases/[caseId]/process/route.ts` (SSE), `process-controls.tsx`, `document-rail.tsx` | `tests/unit/concurrency.test.ts`, `tests/integration/pipeline-run.test.ts` (failure isolation, skip completed); E2E live progress |
| FR-12 | Model & latency transparency: record model ID, duration, token usage, concurrency, run ID | 2, 5 | `processing_runs` metadata, `runs` routes, `run-history.tsx`, `scripts/bench.ts` | `phase-02-gate.md` run row; `plans/evidence/bench-report.json` |
| FR-13 (P1) | Export JSON/Markdown | 4 | `app/api/cases/[caseId]/export/route.ts` | `phase-04-gate.md` smoke (export contains no secrets/answer key) |

---

## 2. Non-functional & architecture requirements (TDD)

| Ref | Requirement | Phase | Evidence |
|---|---|---|---|
| TDD §2.1 | Explicit pinned open-weight model; no router/closed fallback | 1–2 | `lib/env.ts` rejects `auto`; `tests/unit/env.test.ts`; run metadata `model_id` |
| TDD §2.2 | Model for interpretation; code for facts | 2–3 | pipeline split `lib/inference` vs `lib/normalization`+`lib/reconciliation`; no model calls in P3 |
| TDD §2.3 | Source provenance mandatory | 2 | provenance unit tests; `phase-02-gate.md` 100% facts with page+quote |
| TDD §2.4 | No silent merge | 3–4 | no merge code path; state machine; E2E; copy audit |
| TDD §2.5 | Bounded parallelism | 2 | `tests/unit/concurrency.test.ts`; `pipeline-run.test.ts` in-flight assertions |
| TDD §2.6 | Fail locally | 2 | `pipeline-run.test.ts` one-doc-fails → `partial` |
| TDD §2.7 | Reproducible evaluation (versioned prompts/schemas/rules/config) | 1–5 | constants on `processing_runs`; `meta` in eval/bench reports |
| TDD §2.8 | Demo-safe data (synthetic only; hosted inference disclosed) | 1, 4, 6 | banner; `cases.is_synthetic` check constraint; README disclosure |
| TDD §4 | Trust boundaries; model output untrusted | 1–4 | Zod validation at every boundary; `server-only`; RLS; ownership checks |
| TDD §5 | Runtime configuration (env names/limits) | 1 | `lib/env.ts` + tests; `.env.example` |
| TDD §6 | Data model: 9 tables, enums, constraints, indexes | 0–1 | `supabase/migrations/0001_init.sql`; Supabase advisors in P6 |
| TDD §7.5 | Timeouts, bounded retries with backoff+jitter, idempotent retries | 2 | `fireworks-adapter.test.ts` (429/timeout/truncation); `pipeline-run.test.ts` idempotency |
| TDD §7.6 | Sequential vs concurrent benchmark, observed results | 5 | `plans/evidence/bench-report.json` |
| TDD §8.1 | File validation: magic bytes, limits, SHA-256, private storage, never executed | 1–2 | `tests/unit/file-validation.test.ts`; storage policy in migration |
| TDD §8.2–8.3 | Text-first ingestion + optional image path with approximate locators | 2 | `tests/unit/file-validation.test.ts`; live smoke D1 (text) + D2/D7 (vision); `phase-02-gate.md` |
| TDD §8.4 | Evidence-grade fact = doc + page + quote + raw value; incomplete facts not strong evidence | 2–3 | `isEvidenceGrade` in `schemas.ts`; unit tests; `extraction-schema.test.ts` |
| TDD §9 | ParsedDate struct; supported calendars only; precision rules; identifier comparability; place/relationship rules | 3 | `dates.test.ts`, `identifiers.test.ts`, `places.test.ts`, `relationships.test.ts` |
| TDD §10 | All-pairs for fixture, 5 states, weights 35/30/20/10/5, coverage rules, breakdown stored, versioned config, 4 labels | 3 | `scoring.test.ts`; `reconciliation-matrix.test.ts` (28/28) |
| TDD §11 | Explanation grounding & fallback | 4 | `explain-grounding.test.ts`, `explain-run.test.ts` |
| TDD §12 | API surface | 1–4 | Contracts §10; route files; gate smoke tests |
| TDD §13 | Workspace layout, graph entities/edge states, detail panel, text+icon+colour | 4 | E2E + screenshots; `web-design-guidelines` audit notes |
| TDD §14 | Security & privacy hackathon mode | 1, 6 | `plans/evidence/security-review.md`; synthetic banner; delete case; no text logging |
| TDD §15 | Error-handling matrix | 2 | Contracts §11 code map; `fireworks-adapter.test.ts`; `pipeline-run.test.ts`; `document-rail` error messages |
| TDD §16 | Unit / integration / E2E / evaluation tests | 1–5 | `tests/unit/*`, `tests/integration/*`, `tests/e2e/*`, `eval-report.json` |
| TDD §19 | Build risks & scope controls | all | Master §9 risk register; scope guard in P6 |
| TDD App. A | Prompt guardrails | 2, 4 | `lib/inference/prompts.ts` (wording per TDD App. A + Contracts §7) |

---

## 3. Success criteria (`docs/01-project-overview.md` §9)

| Criterion | Phase | Evidence |
|---|---|---|
| Reviewer can upload + process synthetic packet without developer intervention | 1–4 | E2E `demo-case.spec.ts` |
| Candidate relationships/conflicts easier to inspect than a raw document list | 4 | graph + detail panel screenshots |
| Every displayed fact traceable to document + page/excerpt | 2, 4 | provenance tests; UI quote rendering; eval provenance rate |
| Reviewer can accept/reject/defer | 4 | E2E + `review-state.test.ts` |
| No link treated as verified or merged without explicit human action | 3–4 | data model (no verified state); copy audit; E2E |
| Pipeline uses pinned open-weight model via Nexus, no closed fallback | 2 | run metadata; env validation test |
| Multiple document jobs processed concurrently, bounded, error-handled | 2 | concurrency + pipeline tests; live run |
| Model outputs schema-validated before use | 2, 4 | Zod at both model boundaries + tests |
| Normalization & scoring reproducible/deterministic | 3 | matrix test run-twice deep-equal |
| Parallel vs sequential latency measured on same fixture | 5 | `bench-report.json` |
| Extraction errors, unresolved conflicts, false candidate links reported honestly | 5, 6 | `eval-report.json` metrics + README limitations |
| 2-minute demo explains problem, shows concurrent processing, correct link, rejects lookalike, resolves/defers conflict | 5 | `plans/demo-script.md`; video |
| Judge understands model interpretation vs deterministic evidence checks | 4–5 | UI labels ("AI-generated summary", states/methods, breakdown) |

---

## 4. Definition of Done (`docs/02-product-requirements.md` §20 / TDD §20)

| # | Item | Phase | Evidence |
|---|---|---|---|
| 1 | Eight-document synthetic case processed end to end | 2–4 | live run + E2E + eval report |
| 2 | Every accepted fact retains raw value + source evidence | 2 | provenance tests + live DB spot-check |
| 3 | Tested calendar conversion + several name variants | 3 | `dates.test.ts`, `names.test.ts`, matrix |
| 4 | Lookalike surfaced as conflict, not automatically linked | 3–4 | matrix (D7 pairs `conflicting_evidence`) + E2E reject |
| 5 | Ranking deterministic, transparent, not "confidence" | 3–4 | `scoring.test.ts`, breakdown UI, copy grep |
| 6 | Graph + comparison panel show candidate links and source evidence | 4 | E2E + screenshots |
| 7 | Accept/reject/defer recorded in append-only audit trail | 4 | `review-state.test.ts`, `review-audit.test.ts`, E2E |
| 8 | One document can fail without aborting the case | 2 | `pipeline-run.test.ts` |
| 9 | Pinned open-weight model through Nexus, no closed fallback | 2 | run metadata + env test + README disclosure |
| 10 | Sequential and concurrent benchmarks recorded on same fixture | 5 | `bench-report.json` |
| 11 | App warns against uploading real client records | 1, 4 | banner + E2E assertion |
| 12 | Judge understands use case + limitations from demo alone | 5–6 | demo script + video + README |

---

## 5. Hackathon submission requirements (verified 16 Dec 2026)

| Requirement | Phase | Evidence |
|---|---|---|
| New project built during event using Fireworks Nexus for meaningful work | 2–6 | run metadata, eval/bench reports, README |
| Track identified (Indie) + coding agent + model option (Fireworks-hosted open-weight-only) | 6 | `plans/submission-checklist.md` |
| Public GitHub repo | 6 | repo URL in checklist; no secrets |
| Demo video on HackerSquad, human speaker, no AI voiceover | 6 | video + `plans/demo-script.md` |
| Private Nexus usage proof: redacted dashboard screenshot (models used, usage/spend during build window), estimated savings, short note tying Nexus activity to project | 6 | checklist item + screenshot in private submission (not in public repo) |
| Honest evidence (measured vs estimated distinguished; no fabricated usage) | 5–6 | `bench-report.json`, `eval-report.json`, notes |
| Rules re-checked before submission; deadline Mon 21 Dec, 1:29 PM IST | 6 | checklist |
