# Phase 2 — Hybrid Ingestion + Model Extraction Pipeline

**Status:** ☐ pending
**Est. effort:** ~5 h
**Depends on:** Phase 1 gate (G1) passed
**Skills to load first:** `supabase`, `superpowers:test-driven-development`, `vitest`
**Requirements covered:** FR-02 (upload validation complete), FR-03 (extraction + provenance), FR-11 (processing progress & failures), FR-12 (model/latency transparency), TDD §7.1–7.5, §8, §15, §16

---

## 1. Goal

One click on **Run analysis** processes all documents of a case concurrently
with a bounded worker pool through the pinned Fireworks model, turns each
document into Zod-validated person mentions + attribute facts with source
provenance, persists results incrementally, isolates per-document failures,
and streams live progress to the UI. After this phase the 8-document demo case
runs end to end from upload to persisted, quoted facts — reconciliation and
explanations are still stubs.

## 2. Prerequisites

- Phase 1 gate green; `pnpm dev` runs; demo case loads 8 documents.
- Live Fireworks connectivity: `FIREWORKS_API_KEY`, `FIREWORKS_MODEL_ID=accounts/fireworks/models/glm-5p3-flash`, `FIREWORKS_BASE_URL` set.
- Deps installed: `pdfjs-dist`, `@napi-rs/canvas`, `sharp`, `zod`, `p-limit`, `tsx`.

## 3. Deliverables

### 3.1 Ingestion (`lib/ingestion/`)

| File | Contents |
|---|---|
| `validate.ts` | finalize P1 helpers; `validateUploadedFile({ buffer, filename, mime, caseDocCount, limits })` → `{ type, ext, sha256, byteLength }` or `AppError` (`UNSUPPORTED_FILE_TYPE`, `FILE_TOO_LARGE`, `TOO_MANY_DOCUMENTS`) |
| `text.ts` | `prepareText(buffer)` → `{ pageCount: 1, pages: [{ page: 1, text, sourceKind: "text" }] }`; empty → `EMPTY_TEXT` |
| `pdf.ts` | `preparePdf(buffer, { maxPages })` using `pdfjs-dist/legacy/build/pdf.mjs`: per-page text via `getTextContent()`; pages with `text.trim().length < SCANNED_TEXT_THRESHOLD_CHARS (40)` → render to canvas (`@napi-rs/canvas` `createCanvas`, viewport scale `PDF_RENDER_SCALE`) → JPEG (`quality 82`) → `imageJpegBase64`; `pageCount > maxPages` → `TOO_MANY_PAGES`; unreadable → `CORRUPT_PDF`; zero pages → `CORRUPT_PDF` |
| `image.ts` | `prepareImage(buffer)` via `sharp`: `.rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()` → one image page (`sourceKind: "image"`) |
| `prepare.ts` | `prepareDocumentInput(document, buffer)` → `PreparedDocumentInput { documentId, filename, pageCount, pages: PreparedPage[], totalChars }`; dispatches on `detectFileType`; classifies errors |

Notes:
- `@napi-rs/canvas` exports `DOMMatrix`, `ImageData`, `Path2D`; before importing
  pdfjs set `globalThis.DOMMatrix ??= DOMMatrix` etc. if pdfjs complains.
- If pdfjs fake-worker import fails in Node, set
  `GlobalWorkerOptions.workerSrc` to the resolved `pdfjs-dist/legacy/build/pdf.worker.mjs`.
- `next.config.ts`: `serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "sharp"]`.

### 3.2 Inference (`lib/inference/`)

| File | Contents |
|---|---|
| `schemas.ts` | Zod mirror of `extraction_schema_v1` + the JSON Schema object for `response_format` (Contracts §7.1); `ExtractionResult` types; `postValidateExtraction(raw, { documentId, pageCount, modelId })` → clamps/validates page range, marks empty quotes `unavailable`, defaults `identifier_type`, rejects `MODEL_DOCUMENT_ID_MISMATCH`; `isEvidenceGrade(fact)` helper |
| `prompts.ts` | `PROMPT_VERSION="extract_v1"`; `EXTRACTION_SYSTEM_PROMPT` (TDD App. A wording + rules in Contracts §7.1: one mention per subject; raw value exact incl. script/digits; `[not recorded]` is not a fact; relationship semantics; Jalali hint; image pages → approximate; JSON only); `buildExtractionUserContent(prepared)` → content parts (header, `--- PAGE n ---` text, `image_url` data URLs with `Page n (image)` captions) |
| `fireworks.ts` | `import "server-only"`; `chatJson({ name, schema, messages, maxTokens? })` per Contracts §6: fetch to `${FIREWORKS_BASE_URL}/chat/completions`, timeout, retry/backoff/jitter, `Retry-After`, `finish_reason === "length"` retry with 8192 tokens, JSON parse retry once, typed `AppError` classification (`MODEL_TIMEOUT`, `MODEL_RATE_LIMITED`, `MODEL_SERVER_ERROR`, `MODEL_INVALID_JSON`, `MODEL_TRUNCATED`), returns `{ json, rawContent, finishReason, usage, providerRequestId, durationMs, attempts }`; exports `isRetryableHttpStatus` for tests |
| `extract.ts` | `extractDocument(prepared, opts)` → builds messages → `chatJson` → `postValidateExtraction` → returns `{ extraction, meta }` (usage, attempts, durationMs) |

### 3.3 Concurrency & pipeline

| File | Contents |
|---|---|
| `lib/pipeline/concurrency.ts` | `mapWithConcurrency` exactly per Contracts §8 + `tests/unit/concurrency.test.ts` (limit respected via in-flight counter; input order; worker rejection doesn't abort; `limit<1` throws; empty input) |
| `lib/pipeline/persist.ts` | `persistExtraction(admin, { document, extraction, run, pageCount, modelId })`: delete existing `person_mentions` for the document (cascade facts) → insert mentions (`mention_key`, `role_in_document`, `display_name`, `extraction_status`) → insert facts (`attribute_type`, `raw_value`, `source_page`, `source_quote`, `source_locator_status`, `ambiguity_status`, `calendar_system`, `identifier_type`, `relationship_role`, `relationship_person`, `extraction_model_id`) → update document (`status`, `page_count`, `extraction_run_id`, `error_code=null`) → `case_events` `document_completed`. Idempotent by construction (delete-then-insert). |
| `lib/pipeline/run.ts` | `runProcessing({ caseId, userId, mode, forceReprocess, emit, deps? })`. `deps` (injectable for tests) = `{ admin, extractDocument, prepareDocumentInput, persistExtraction, runReconciliation, runExplanations }`; defaults are the real implementations. Lifecycle + SSE events exactly per Contracts §8. Mode `sequential` → limit 1; `concurrent` → `MAX_CONCURRENT_DOCUMENTS` (4). Skip docs already `completed` unless `forceReprocess`. Marks doc `processing` before, `completed|failed` after (with `error_code`, `error_message`). `case_events` for `run_started`, `document_failed`, `run_completed`. Finalize run row: status `completed|partial|failed`, `completed_at`, `duration_ms`, metadata `{ usage, perDocument: [{ documentId, durationMs, attempts, status }], counts }`; case → `review` (or `failed`). |

Phase 2 stubs: `runReconciliation` and `runExplanations` are no-op async
functions returning `{ candidates: 0, conflicts: 0, explanationsValid: 0 }`
until Phase 3/4 replace them (same module boundary).

### 3.4 API routes

- `app/api/cases/[caseId]/process/route.ts` — `runtime="nodejs"`,
  `maxDuration=300`, `dynamic="force-dynamic"`; Zod body
  `{ mode: "concurrent"|"sequential", force_reprocess?: boolean }` (default
  `concurrent`); `requireUser` + `requireCaseOwner`; guards `NO_DOCUMENTS`
  (400), `RUN_IN_PROGRESS` (409, check for a `running` run on the case);
  returns `text/event-stream` `ReadableStream` consuming `runProcessing`'s
  `emit`; `: ping` heartbeat every 15 s; closes on completion. If request has
  `Accept: application/json`, starts the run and returns `{ runId }` (polling
  path).
- `app/api/cases/[caseId]/runs/route.ts` — `GET` list runs desc.
- `app/api/cases/[caseId]/runs/[runId]/route.ts` — `GET` run + per-document
  status (for polling fallback).
- `app/api/cases/[caseId]/mentions/route.ts` — `GET` mentions with facts + doc
  info, ordered by document then `mention_key`.

### 3.5 UI (workspace shell)

- `components/workspace/process-controls.tsx` — mode select
  (`concurrent` default / `sequential`), "Run analysis" button; consumes the
  SSE stream via `fetch` + `ReadableStream` reader (`getReader()` +
  `TextDecoder`, parse `event:`/`data:` frames); updates per-doc statuses live;
  on `run_completed` calls `router.refresh()` and shows summary (duration, docs
  completed/failed, candidates, conflicts); disables while running; `aria-live`
  progress region; surfaces `document_failed` messages actionably (PRD §15).
- `components/workspace/document-rail.tsx` — document list with status badges
  (queued / processing / completed / failed / needs review), page count, error
  code message + "Retry" hint; upload input (multi-file); delete before processing.
- Wire both into `app/(app)/cases/[caseId]/page.tsx`.
- `components/workspace/state-badge.tsx` — shared text+icon+colour badge.

### 3.6 Scripts & tests

- `scripts/smoke-extract.ts` — `pnpm tsx scripts/smoke-extract.ts <path-to-file>`
  → runs `prepareDocumentInput` + `extractDocument` with the real API and prints
  `{ pageCount, pages, extraction, meta }` (for live gate; no DB needed).
- `tests/unit/concurrency.test.ts`
- `tests/unit/file-validation.test.ts` — extend with real fixture buffers
  (`fixtures/synthetic-case/files/D1…D8`) → expected detected types; corrupt PDF
  → `CORRUPT_PDF`.
- `tests/integration/fireworks-adapter.test.ts` — mocked `globalThis.fetch`:
  success; 429 then 200 (retries, attempts=2); timeout → retry → `MODEL_TIMEOUT`;
  500 → retry; `finish_reason:"length"` → retry with larger max_tokens;
  invalid JSON → one retry then `MODEL_INVALID_JSON`; 400 → no retry;
  `document_id` mismatch → `MODEL_DOCUMENT_ID_MISMATCH`.
- `tests/integration/extraction-schema.test.ts` — valid payload passes; missing
  quote → `unavailable`; out-of-range page → `unavailable`; unknown
  `attribute_type` → rejected.
- `tests/integration/pipeline-run.test.ts` — with injected fake deps:
  concurrent mode max in-flight == limit (track counter); sequential == 1;
  one doc throws → run `partial`, others `completed`; `force_reprocess=false`
  skips completed docs; re-persist doesn't duplicate (fake repo assertion);
  `run_completed` event payload correct.
- Optional `tests/fixtures/mock-extraction/*.json` — saved valid model outputs
  per fixture document used by integration/E2E-mock tests.

## 4. Implementation order

1. `lib/ingestion/*` + unit tests on real fixture buffers (pure Node paths first: txt, pdf text, image; then canvas render).
2. `lib/inference/schemas.ts` + `prompts.ts` + adapter + mocked-fetch tests.
3. `lib/inference/extract.ts` + `scripts/smoke-extract.ts` → **live single-doc
   smoke on D1 and D2** (D2 validates the vision path and Dari transcription).
4. `lib/pipeline/concurrency.ts` + tests; `persist.ts`; `run.ts` + fake-dep tests.
5. Process/runs/mentions routes + SSE stream.
6. Workspace process controls + document rail UI.
7. Live run on the demo case (8 docs) → inspect persisted facts in Supabase;
   write gate file.

## 5. Verification & Evidence Gate (G2)

```bash
pnpm typecheck
pnpm test:unit
pnpm test:integration
pnpm tsx scripts/smoke-extract.ts fixtures/synthetic-case/files/D1-passport-extract.pdf
pnpm tsx scripts/smoke-extract.ts fixtures/synthetic-case/files/D2-birth-certificate.pdf
pnpm tsx scripts/smoke-extract.ts fixtures/synthetic-case/files/D7-second-passport.png
pnpm dev   # then: load demo case → Run analysis (concurrent)
```

Gate criteria (all must be evidenced in `plans/evidence/phase-02-gate.md`):

- [ ] Unit + integration suites green (list test counts).
- [ ] D1 smoke: name `MARYAM RAHIMI`, dob `21 MAR 1990`, place `KABUL`, passport `P1234567` with page 1 + quote.
- [ ] D2 smoke: Persian raw name `مریم رحیمی`, Jalali dob `۱ فروردین ۱۳۶۹` (or ASCII digits with `calendar_system: "jalali"`), place `کابل`, father/mother relationships; `source_locator_status: "approximate"`.
- [ ] D7 smoke: `MARIAM RAHIMI`, `21 MAR 1991`, `HERAT`, `P7654321`.
- [ ] Live demo run: 8/8 documents `completed`; run row has model ID, prompt/schema versions, mode `concurrent`, concurrency 4, duration; SSE progress observed in UI.
- [ ] Every persisted fact has `raw_value`, `source_page`, `source_quote`; no fact from D6 has attribute_type `dob`.
- [ ] One failing document (e.g. temporarily corrupt upload or mocked failure) → run `partial`, other docs completed, failed doc shows actionable error.
- [ ] No document text or secret in server logs.

## 6. Exit checklist

- [ ] All deliverables exist with the paths above
- [ ] `next.config.ts` has `serverExternalPackages` + fixture tracing include
- [ ] No `any` in public function signatures; model output validated by Zod before persistence
- [ ] Gate file written; status in `plans/README.md` ticked

## 7. Not in this phase

Normalization/comparison/scoring (P3 — stubs return zero candidates),
explanations (P4), graph/table/review UI (P4), eval/benchmark (P5).

## 8. Pitfalls

- pdfjs in Node: use the **legacy build**; ensure canvas globals before import;
  set `GlobalWorkerOptions.workerSrc` if fake worker fails; our fixture PDFs use
  built-in Helvetica (no standard-font fetch needed).
- Structured outputs: `response_format` json_schema disables reasoning output
  and truncated output (`finish_reason: "length"`) yields invalid JSON — the
  adapter must check `finish_reason` before parsing and retry with more tokens.
- `max_tokens` must leave room for the 8-doc worst case (facts are small; 4096
  default is plenty; retry at 8192 on truncation).
- Never trust `document_id` echoed by the model — compare with the supplied id.
- Model may return Persian digits (`۱`) — keep `raw_value` exactly; ASCII
  conversion belongs to normalization (P3), not the extractor.
- Images: one `image_url` part per image page in page order; keep base64 payload
  reasonable (900×1200 JPEG ≈ 60–110 KB per fixture page).
- Vercel: reading `fixtures/…` via `fs` needs `outputFileTracingIncludes`;
  native packages (`sharp`, `@napi-rs/canvas`) need `serverExternalPackages`.
- Do not retry schema failures indefinitely (TDD §7.5): classify and fail the doc.
