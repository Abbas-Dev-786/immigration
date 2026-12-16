# Phase 2 Gate — Hybrid Ingestion + Model Extraction Pipeline

**Date:** 16 December 2026
**Status:** ◐ in progress — static gates green in the build sandbox; live Fireworks gates must be run from the user's terminal.
**Plan:** [`plans/phase-02-ingestion-extraction.md`](../phase-02-ingestion-extraction.md)

---

## 1. Deliverables (all present)

### Ingestion (`lib/ingestion/`)
- `types.ts` — `PreparedPage`, `PreparedDocumentInput`
- `text.ts` — UTF-8 TXT → one text page (`EMPTY_TEXT` on blank/invalid)
- `image.ts` — sharp auto-rotate + bounded resize (`IMAGE_MAX_EDGE_PX`) + JPEG re-encode
- `pdf.ts` — pdfjs-dist 6.5 legacy build; per-page text; pages with < 40 chars rendered via `@napi-rs/canvas` to JPEG (installs `DOMMatrix`/`ImageData`/`Path2D` globals); `TOO_MANY_PAGES`, `CORRUPT_PDF`; `loadingTask.destroy()` cleanup
- `prepare.ts` — magic-byte dispatch (`prepareDocumentInput`)

### Inference (`lib/inference/`)
- `types.ts` — chat content parts, request/result types, usage
- `schemas.ts` — Zod extraction contract (`extraction_schema_v1`), `EXTRACTION_JSON_SCHEMA` for `response_format`, `postValidateExtraction` (document-id match, page clamping, empty-quote downgrade, evidence-grade flag, mention-key de-duplication, identifier-type default, limits)
- `prompts.ts` — `extract_v1` system prompt (TDD App. A + contract §7.1) and `buildExtractionUserContent` (page-labelled text + `image_url` data URLs)
- `fireworks.ts` — pinned-model chat completions adapter: json_schema response format, `temperature: 0`, per-attempt `AbortSignal.timeout`, retries with exponential backoff + jitter, `Retry-After` (≤10 s), truncation retry with 8192 tokens, single malformed-JSON retry, fast-fail on 4xx, typed `AppError` classification
- `extract.ts` — `extractDocument(prepared)` → `{ extraction, meta }`

### Pipeline (`lib/pipeline/`)
- `events.ts` — typed SSE event union + `formatSseEvent` + `parseRunStreamEvent` guard
- `concurrency.ts` — `mapWithConcurrency` bounded worker pool (in-flight cap, input order, failure isolation)
- `store.ts` — `PipelineStore` boundary + Supabase implementation (`createSupabasePipelineStore`)
- `persist.ts` — `persistExtraction`: delete-then-insert mentions/facts (idempotent), document → completed with page count + run id, `document_completed` audit event
- `run.ts` — `runProcessing` lifecycle with injectable `PipelineDeps`: run row, case status, bounded pool (sequential = 1 / concurrent = `MAX_CONCURRENT_DOCUMENTS`), per-document status + SSE events, usage aggregation, `partial` on failures, metadata (`usage`, `perDocument`, `counts`, `errors`), run/case finalization
- `summaries.ts`, `explain-run.ts` (Phase 4 stub), `lib/reconciliation/run.ts` (Phase 3 stub)
- `lib/sse.ts` — SSE frame parser (shared client/server)

### API routes
- `POST /api/cases/[caseId]/process` — `runtime=nodejs`, `maxDuration=300`; guards `NO_DOCUMENTS` (400) and `RUN_IN_PROGRESS` (409); SSE stream with `: ping` heartbeat every 15 s; JSON outcome when `Accept` is not `text/event-stream`
- `GET /api/cases/[caseId]/runs` — run history
- `GET /api/cases/[caseId]/runs/[runId]` — run + per-document status (polling fallback)
- `GET /api/cases/[caseId]/mentions` — mentions with facts + document labels

### UI
- `hooks/use-process-run.ts` — starts the run, reads the SSE stream (`getReader` + `parseSseBuffer`), exposes live `documentStatuses`, summary, error; refreshes server data on completion
- `components/workspace/process-controls.tsx` — concurrent/sequential toggle (`aria-pressed`), Run analysis button, `role="status" aria-live="polite"` progress line, error alert, run summary (completed / failed / candidates / conflicts)
- `components/workspace/case-workspace-panel.tsx` — shares live statuses between controls and `DocumentRail`
- `app/(app)/cases/[caseId]/page.tsx` — wired to the panel

### Scripts / tests / config
- `scripts/smoke-extract.ts` + `scripts/tsconfig.json` → `pnpm smoke:extract <file>` (live single-doc gate; tsconfig maps `server-only` to the stub for tsx)
- `scripts/check-rls.ts` — now prints PostgREST response body + actionable hints
- `vitest.config.ts` — setup file with deterministic test env; `tests/setup-env.ts`
- `tests/unit/concurrency.test.ts` (5), `tests/unit/sse.test.ts` (3)
- `tests/integration/ingestion-prepare.test.ts` (5 — real fixtures through pdfjs/canvas/sharp)
- `tests/integration/extraction-schema.test.ts` (7)
- `tests/integration/fireworks-adapter.test.ts` (9 — mocked fetch)
- `tests/integration/pipeline-run.test.ts` (6 — in-memory store + fake model)
- `package.json`: `test:integration`, `smoke:extract`

---

## 2. Static gate results (run in sandbox)

| Command | Result |
|---|---|
| `pnpm typecheck` | ✅ exit 0 |
| `pnpm lint` | ✅ 0 errors, 0 warnings |
| `pnpm test` | ✅ **9 files, 61/61 tests passed** (unit 34, integration 27) |

Test breakdown: env 9, file-validation 11, auth-helpers 6, concurrency 5, sse 3,
ingestion-prepare 5, extraction-schema 7, fireworks-adapter 9, pipeline-run 6.

Offline ingestion check already proven inside `ingestion-prepare.test.ts`:
- D1 (text PDF) → text page containing `P1234567` and `21 MAR 1990`
- D2 (scanned PDF) → image page (JPEG base64, no text layer)
- D4 (TXT) → text page containing `M RAHIMI`
- D7 (PNG) → normalized JPEG image page
- unsupported bytes → `UNSUPPORTED_FILE_TYPE`

---

## 3. Pending live gate checklist (user terminal, repo root)

```bash
pnpm build
pnpm smoke:extract fixtures/synthetic-case/files/D1-passport-extract.pdf
pnpm smoke:extract fixtures/synthetic-case/files/D2-birth-certificate.pdf
pnpm smoke:extract fixtures/synthetic-case/files/D7-second-passport.png
pnpm dev
```

Expected smoke results:
- **D1** — `MARYAM RAHIMI`, `21 MAR 1990`, `KABUL`, passport `P1234567`; `source_locator_status: "verified"`; page 1; quotes present.
- **D2** — raw Persian name `مریم رحیمی`, Jalali dob `۱ فروردین ۱۳۶۹` (or ASCII digits with `calendar_system: "jalali"`), place `کابل`, father `احمد رحیمی`, mother `فاطمه رحیمی`; `source_locator_status: "approximate"`.
- **D7** — `MARIAM RAHIMI`, `21 MAR 1991`, `HERAT`, passport `P7654321`.

Dev smoke (demo case → **Run analysis**, concurrent):
- [ ] Per-document statuses update live (Queued → Processing → Completed) and the `aria-live` line counts finished documents
- [ ] Run summary shows 8 completed / 0 failed; run row has model id, prompt/schema versions, mode `concurrent`, concurrency 4, duration
- [ ] SQL: `select d.filename, count(distinct m.id) as mentions, count(f.id) as facts from public.documents d left join public.person_mentions m on m.document_id = d.id left join public.attribute_facts f on f.person_mention_id = m.id group by d.filename order by d.filename;` → 8 rows, all with facts
- [ ] SQL: `select count(*) filter (where source_quote is null or source_page is null) as missing_provenance, count(*) as total from public.attribute_facts;` → `missing_provenance = 0`
- [ ] SQL: no `dob` fact exists for `D6%`
- [ ] Re-run analysis → completed documents are skipped (`counts.skipped = 8`) and no duplicate facts appear
- [ ] Server logs contain no document text or secrets

After the checklist passes, tick Phase 2 in `plans/README.md`.

---

## 4. Deviations from the phase document

| # | Deviation | Rationale |
|---|---|---|
| 1 | `runProcessing` takes an injected `PipelineDeps` + `PipelineStore` instead of calling the admin client directly | Keeps orchestration unit-testable with an in-memory store and fake model; production wiring is `createDefaultPipelineDeps(admin)` |
| 2 | `scripts/smoke-extract.ts` runs through `pnpm smoke:extract` with `scripts/tsconfig.json` mapping `server-only` to the test stub | tsx does not see Vitest aliases; Next's bundler is unaffected (root tsconfig unchanged) |
| 3 | pdfjs-dist 6.5: `isEvalSupported` option removed and `loadingTask.destroy()` used | Option no longer exists in v6 `DocumentInitParameters`; the document proxy has no `destroy()` in v6 |
| 4 | `lib/api-client.ts` exports `readApiError`; `lib/data/storage.ts` gains `downloadDocumentObject` | Needed by the streaming hook and the pipeline download step |
| 5 | Added `test:integration` and `smoke:extract` npm scripts | Phase 2 creates those targets |
| 6 | SSE `stage` events are emitted before reconciliation and explanation stages even though both are stubs | Keeps the client contract stable for Phases 3–4 |

---

## 5. Fix log (live gate feedback)

### 16 Dec 2026 — D7 (`D7-second-passport.png`) failed with `MODEL_SCHEMA_INVALID`

**Symptom (user, live run):** D7 second passport PNG → `Failed — The model response
did not match the required schema.`

**Diagnosis:** JSON parsed successfully, so the failure was our strict Zod mirror
of `extraction_schema_v1` rejecting a model response that drifted slightly from
the contract (e.g. `null` in an optional field, a near-synonym label such as
`date_of_birth`, or a numeric string for `source_page`). The generic message hid
which path failed.

**Fix (`lib/inference/schemas.ts`):**
- JSON Schema sent to Fireworks stays strict (unchanged contract for the model).
- Zod parser is now liberal about optional/nullable fields and coerces
  deterministic drift: attribute-type synonyms (`date_of_birth` → `dob`,
  `passport_number` → `document_id`, …; unknown → `other`), identifier/role
  synonyms, calendar aliases (`solar_hijri`/`persian` → `jalali`), numeric
  `raw_value` → string, numeric-string `source_page` → number, `null`/missing
  optional fields → safe defaults.
- Structural violations (e.g. `people` not an array, > 8 mentions, > 40 facts)
  still raise `MODEL_SCHEMA_INVALID` — now with the failing path + Zod message in
  `AppError.message`, the issues list in `details`, and a server-side
  `console.error` (documentId + paths only, never document text).
- `lib/pipeline/run.ts` logs `[pipeline] document failed` with `{documentId, code, message}`.
- `scripts/smoke-extract.ts` prints `AppError.details` on failure.

**Tests:** `tests/integration/extraction-schema.test.ts` expanded to 11 tests
(synonym mapping, null tolerance, numeric coercion, structural failure with
issue details). Total suite: **9 files, 64/64 passing**; `pnpm typecheck` and
`pnpm lint` clean.

**Re-verification (user):** re-run analysis — the 7 completed documents are
skipped and only D7 (status `failed`) is reprocessed. Or directly:
`pnpm smoke:extract fixtures/synthetic-case/files/D7-second-passport.png`.

### 16 Dec 2026 — D7 smoke passed; image locators enforced as `approximate`

`pnpm smoke:extract fixtures/synthetic-case/files/D7-second-passport.png` →
`finishReason: "stop"`, 1 attempt, 2,298 tokens, 4.5 s. Extracted:
- `name` = `RAHIMI MARIAM` (quote `Surname: RAHIMI Given names: MARIAM`)
- `dob` = `21 MAR 1991` (`gregorian`)
- `place` = `HERAT`
- `document_id` = `P7654321` (`passport`)
- mention `person_1`, role `passport_holder`, display `MARIAM RAHIMI`

Observation: the model returned `source_locator_status: "verified"` for facts
transcribed from the PNG. Per TDD §8.3 an image transcription can never be
verified against a text layer, so `postValidateExtraction` now **forces**
`approximate` whenever the fact's page is an image page (page kinds are passed
from `extractDocument`). New unit test covers this; suite is now **65/65**.

Remaining to close Phase 2: re-run analysis in the UI (D7 retried, 7 completed
skipped → expect 8/8), D1/D2 smoke outputs, and the SQL provenance checks in §3.

### 16 Dec 2026 — D1 and D2 smoke passed

- **D1** (`D1-passport-extract.pdf`, text page, 333 chars, 1 attempt, 983 tokens, 4.4 s):
  `MARYAM RAHIMI`, `21 MAR 1990` (gregorian), `KABUL`, `P1234567` (passport) — all `verified`, evidence-grade, quotes present.
- **D2** (`D2-birth-certificate.pdf`, image page, 1 attempt, 2,479 tokens, 6.4 s):
  raw `مریم رحیمی`, `۱ فروردین ۱۳۶۹` with `calendar_system: "jalali"`, `کابل`, relationship father `احمد رحیمی`, mother `فاطمه رحیمی` — all `approximate`, evidence-grade, quotes present.

Both match the Phase 2 gate expectations. Remaining: UI re-run to 8/8 and SQL provenance checks.

---

## 6. Live gate closure (16 Dec 2026)

- Reprocess with `extract_v2`/`extract_v3` + primary-subject guard → **8 mentions (one per document)**; live run summary **8 completed, 0 failed** (60.1 s first run; 20.5 s on the final re-run).
- `candidate_matches = 28`, `match_evidence = 140` confirms 8 mentions × C(8,2) pairs.
- Live fact dump verified provenance fields on every fact (`source_quote`, `source_page`, `source_locator_status`) and confirmed D6 has no `dob` fact.
- **Phase 2: DONE.**
