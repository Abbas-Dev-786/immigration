# Architecture & Contracts

**Status:** authoritative for implementation. If code and this document
disagree, fix one and record it in the phase gate file.

---

## 1. Conventions

- Next.js 16 App Router, TypeScript strict, no `src/` dir, alias `@/*` → repo root.
- Route handlers live in `app/api/**/route.ts`, all with `export const runtime = "nodejs"`.
- Server-only modules start with `import "server-only"` (`lib/supabase/admin.ts`,
  `lib/inference/fireworks.ts`, `lib/ingestion/*`, `lib/pipeline/*`).
- **Reads** in server components / route handlers use the SSR client (publishable
  key + user cookies) so RLS applies. **Writes** that are part of the pipeline or
  audit trail use the admin client (`SUPABASE_SECRET_KEY`) **only after**
  `requireUser()` + ownership check.
- DB rows use snake_case (mirrors Postgres); domain/pipeline types use camelCase.
  Pure functions live in `lib/normalization`, `lib/reconciliation` and never do I/O.
- Every version string is a constant in `lib/constants.ts` and is stored on
  `processing_runs`.

## 2. Environment & configuration (`lib/env.ts`)

Server schema (Zod, cached `getServerEnv()`):

| Var | Rule | Default |
|---|---|---|
| `FIREWORKS_API_KEY` | non-empty (secret) | — |
| `FIREWORKS_MODEL_ID` | non-empty; must **not** equal `auto` | — |
| `FIREWORKS_BASE_URL` | url | `https://api.fireworks.ai/inference/v1` |
| `NEXT_PUBLIC_SUPABASE_URL` | url | — |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | non-empty | — |
| `SUPABASE_SECRET_KEY` | non-empty (secret; never `NEXT_PUBLIC_*`) | — |
| `MAX_DOCUMENTS_PER_CASE` | int 1–12 | 12 |
| `MAX_FILE_SIZE_MB` | int 1–10 | 10 |
| `MAX_PAGES_PER_DOCUMENT` | int 1–10 | 3 |
| `MAX_CONCURRENT_DOCUMENTS` | int 1–8 | 4 |
| `MODEL_REQUEST_TIMEOUT_MS` | int 5 000–120 000 | 60 000 |
| `MODEL_MAX_RETRIES` | int 0–5 | 2 |

Client schema (`getPublicEnv()`): only `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

Constants (`lib/constants.ts`):

```
PROMPT_VERSION="extract_v1"            EXPLAIN_PROMPT_VERSION="explain_v1"
EXTRACTION_SCHEMA_VERSION="extraction_schema_v1"
EXPLANATION_SCHEMA_VERSION="explanation_schema_v1"
NORMALIZATION_VERSION="norm_v1"        RANKING_VERSION="ranking_v1"
MAX_PAIRS_PER_CASE=200                 EXPLANATION_CONCURRENCY=3
MAX_MENTIONS_PER_DOCUMENT=8            MAX_FACTS_PER_MENTION=20
SCANNED_TEXT_THRESHOLD_CHARS=40        IMAGE_MAX_EDGE_PX=1600
PDF_RENDER_SCALE=1.5                   JPEG_QUALITY=82
STORAGE_BUCKET="documents"
SUPPORTED_MIME=["text/plain","application/pdf","image/png","image/jpeg"]
```

## 3. Supabase clients (`lib/supabase/`)

- `client.ts` — `createBrowserClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)`.
- `server.ts` — `createServerClient(url, publishableKey, { cookies: { getAll: () => cookieStore.getAll(), setAll: (list) => { try { list.forEach(c => cookieStore.set(c.name, c.value, c.options)) } catch { /* called from Server Component – safe to ignore */ } } } })` using `await cookies()`.
- `proxy-client.ts` — same as server but bound to `NextResponse` cookies (used by `proxy.ts`).
- `admin.ts` — `import "server-only"`; `createClient(url, SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })`; throws if called from a client bundle.
- `lib/auth.ts` — `requireUser()` → `{ userId, email }` via `supabase.auth.getClaims()` (throws `UNAUTHENTICATED`); `requireCaseOwner(caseId)` → loads case via SSR client (RLS) or returns `NOT_FOUND`.

`proxy.ts` (repo root): `export async function proxy(request: NextRequest)`; refresh
session via `getClaims()`; unauthenticated + path starts `/cases` → redirect
`/login?next=…`; authenticated + `/login|/signup` → redirect `/cases`.
`config.matcher` excludes `_next/static`, `_next/image`, `favicon.ico`, images.

## 4. Deterministic normalization contract (Phase 3)

### 4.1 Text helpers (`lib/normalization/text.ts`)

`normalizeUnicode(s)` → NFKC; `foldCase(s)` → lowercase; `stripDiacritics(s)` →
remove combining marks + Arabic harakat (U+064B–U+065F, U+0670) ; `normalizeScript(s)`
→ Arabic/Persian variants: `ي→ی`, `ك→ک`, `ة→ه`, `ۀ→ه`, `ؤ→و`, `إ|أ|آ→ا`, `ى→ی`;
`tokenize(s)` → split on non-letter/non-number (Unicode-aware `/[\p{L}\p{N}]+/gu`),
fold, filter empty; `normalizeWhitespace(s)` → trim + collapse.
`normalizeNameTokens(raw)` → `{ raw, normalized, tokens, script: "latin"|"arabic"|"mixed" }`.

### 4.2 Transliteration table (`lib/normalization/transliteration.ts`)

Curated, versioned (`transliteration_table_v1`) token map — **only** fixture vocabulary:
`مریم→maryam`, `رحیمی→rahimi`, `احمد→ahmad`, `فاطمه→fatima`, `کابل→kabul`,
`هرات→herat`, `افغانستان→afghanistan`, `فروردین→farvardin`, `اردیبهشت→ordibehesht`,
`خرداد→khordad`, `تیر→tir`, `مرداد→mordad`, `شهریور→shahrivar`, `مهر→mehr`,
`آبان→aban`, `آذر→azar`, `دی→dey`, `بهمن→bahman`, `اسفند→esfand`.
API: `transliterateToken(token) → string | null`, `transliterateTokens(tokens) → { tokens, changed }`.
Persian digits `۰-۹` → ASCII via `toAsciiDigits(s)`.

### 4.3 Dates (`lib/normalization/dates.ts`) — mirrors TDD §9.2

```ts
type ParsedDate = {
  raw: string;
  calendarSystem: "gregorian" | "jalali" | "unknown";
  year?: number; month?: number; day?: number;
  isoDate?: string;                 // only when deterministic conversion succeeds (day precision)
  precision: "year" | "month" | "day" | "unknown";
  conversionMethod?: string;        // "jalaali-js@<ver>" | "gregorian-format"
  conversionVersion?: string;
  status: "parsed" | "ambiguous" | "unsupported" | "invalid";
};
```

Accepted inputs: `D MMM YYYY` / `D Month YYYY` (English, case-insensitive) →
Gregorian day; `DD/MM/YYYY` → day precision, but if both first and second ≤ 12
→ `ambiguous` (do not guess); `YYYY-MM-DD` → Gregorian; `YYYY` → year precision;
Jalali: `D <PersianMonth> YYYY` (ASCII or Persian digits, optional `calendar_system="jalali"`
hint from the fact) → `jalaaliToGregorian` (via `jalaali-js`), round-trip check
`gregorianToJalaali` must return input → else `invalid`. Unknown month/format →
`unsupported`. Never infer missing components.

`compareDates(a: ParsedDate, b: ParsedDate) → DateComparison`:
- either `invalid|ambiguous|unsupported` → `not_comparable` (reason).
- both day precision → equal `isoDate` ? `agree` (method `date_exact` or
  `date_calendar_converted` if either was converted) : `conflict`.
- different precision (year vs day, year vs month, month vs day) → compare only
  known components: compatible ? `possible_equivalent` (method `date_partial_compatible`,
  details include both precisions) : `conflict` (method `date_partial_conflict`).
- same partial precision → equal ? `agree` : `conflict`.

### 4.4 Names (`lib/normalization/names.ts`)

`compareNames(a: string, b: string) → { status, method, detail }`, rules in order:

1. normalized token-set equality → `agree` (`name_exact`)
2. transliterate both token sets → token-set equality (and changed) → `possible_equivalent` (`name_transliteration`)
3. initial + surname: same token count; for every aligned token either equal or
   one side is a single letter equal to the other's first letter → `possible_equivalent` (`name_initial_surname`)
4. fuzzy: same token count; each aligned token equal or Levenshtein ≤ 1
   (len ≥ 4) or ≤ 2 (len ≥ 6) → `possible_equivalent` (`name_fuzzy_variant`)
5. otherwise → `conflict` (`name_no_match`)

Aliases: evaluate every cross pair of facts in the `name` group (`name`|`alias`
from A × `name`|`alias` from B); group result precedence:
`conflict > agree > possible_equivalent > not_comparable > missing`.

### 4.5 Document identifiers (`lib/normalization/identifiers.ts`)

Canonical form: uppercase, strip whitespace. Comparable only when
`identifier_type` is known on both sides and equal → equal ? `agree` : `conflict`.
Different known types (passport vs national_id) → `not_comparable`
(`identifier_type_mismatch`). Unknown type on either side → `not_comparable`.

### 4.6 Places (`lib/normalization/places.ts`)

Tokenize + transliterate + drop country tokens (`afghanistan`); equal → `agree`
(`place_exact` or `place_transliteration`); if one token set is a subset of the
other (e.g. `kabul` ⊂ `kart e char district 3 kabul`) → `possible_equivalent`
(`place_component_subset`); else `conflict` (`place_no_match`). A value that is
only a dropped country token becomes empty → `not_comparable` (`place_empty`).
One side missing → `missing`.

### 4.7 Relationships (`lib/normalization/relationships.ts`)

`normalizeRelationshipRole(raw)` → `father|mother|spouse|child|sibling|other`
(synonyms: dad→father, mom→mother, daughter/son→child, sister/brother→sibling).
`relationship_role` = related person's relation **to** the mention subject;
`relationship_person` = related person's name as written.
Compare fact pairs: related-person names compared with `compareNames`; if
names match (`agree`/`possible_equivalent`) and roles equal → `agree`
(`relationship_consistent`); roles differ → `conflict` (`relationship_role_conflict`);
different person or unmatched → `not_comparable`.

## 5. Comparison states, scoring v1 and review labels (Phase 3)

Attribute groups: `name` (facts `name`|`alias`), `dob`, `document_id`, `place`,
`relationship`. Each group yields
`{ state, method, factAId, factBId, details }`.

**Evidence-grade rule (TDD §8.4):** a fact is used in comparison only if
`raw_value` non-empty, `source_page` within `1..page_count`, `source_quote`
non-empty and `source_locator_status ∈ {verified, approximate}`. Facts failing
this are stored but excluded from comparison (treated as missing).

```ts
export const RANKING_CONFIG_V1 = {
  version: "ranking_v1",
  weights: { name: 35, dob: 30, document_id: 20, place: 10, relationship: 5 },
  partialCredit: 0.6,
  thresholds: {
    highMinScore: 70, highMinCoverage: 0.5,
    mixedMinScore: 40,
    minAvailableGroups: 2, minCoverage: 0.35,
  },
} as const;
```

- `availableWeight` = Σ weight for groups whose state ∈ {agree, possible_equivalent, conflict}
- `earned` = agree → weight; possible_equivalent → weight × 0.6; conflict → 0
- `score` = availableWeight ? round(earned / availableWeight × 100, 1) : 0
- `coverage` = availableWeight / 100; `availableGroups` = count of available groups
- `conflictCount` = count of groups in state `conflict`

Label (first match wins):
1. `conflictCount > 0` → `conflicting_evidence`
2. `availableGroups < 2 || coverage < 0.35` → `insufficient_evidence`
3. `score >= 70 && coverage >= 0.5` → `high_support_needs_review`
4. `score >= 40` → `mixed_evidence_needs_review`
5. else → `insufficient_evidence`

`ranking_breakdown` (jsonb):

```json
{ "configVersion": "ranking_v1", "score": 81.3, "coverage": 0.75,
  "availableWeight": 75, "availableGroups": 3, "conflictCount": 0,
  "groups": { "name": { "state": "possible_equivalent", "weight": 35, "earned": 21, "method": "name_transliteration" },
              "dob":  { "state": "agree", "weight": 30, "earned": 30, "method": "date_calendar_converted" } } }
```

Candidate generation: all cross-document mention pairs, canonical order
`mention_a_id < mention_b_id` (UUID lexical), cap `MAX_PAIRS_PER_CASE=200`.
28 pairs for the fixture. Re-running reconciliation **upserts** candidates by
`(case_id, mention_a_id, mention_b_id)` preserving `review_status`; evidence is
replaced; explanations whose cited fact IDs no longer belong to the pair become
`explanation_status="not_generated"`.

## 6. Fireworks adapter contract (`lib/inference/fireworks.ts`)

- `POST ${FIREWORKS_BASE_URL}/chat/completions`, headers
  `Authorization: Bearer <FIREWORKS_API_KEY>`, `Content-Type: application/json`.
- Body: `{ model: FIREWORKS_MODEL_ID, messages, temperature: 0, max_tokens: 4096, response_format: { type: "json_schema", json_schema: { name, schema } } }`.
- Messages: `[{ role: "system", content: string }, { role: "user", content: ContentPart[] }]`
  where `ContentPart = { type: "text", text } | { type: "image_url", image_url: { url: "data:image/jpeg;base64,…" } }`.
- Per-attempt timeout `AbortSignal.timeout(MODEL_REQUEST_TIMEOUT_MS)`.
- Retryable: HTTP 429/500/502/503/504, network error, timeout,
  `finish_reason === "length"` (retry once with `max_tokens: 8192`),
  JSON.parse failure (retry once with a stricter system suffix).
  Respect numeric `Retry-After` ≤ 10 s. Backoff `500ms·2^(n-1) + jitter(0–250ms)`.
  Max attempts = `1 + MODEL_MAX_RETRIES`.
- Non-retryable: 400/401/403/404/422, schema failure, `document_id` mismatch.
- Returns `{ json, rawContent, finishReason, usage, providerRequestId, durationMs, attempts }`.
- Never logs prompts containing document text or the API key.

## 7. Model JSON contracts

### 7.1 Extraction (`extraction_schema_v1`)

Root (required: `document_id`, `people`; `additionalProperties: false`):

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["document_id", "people"],
  "properties": {
    "document_id": { "type": "string" },
    "people": {
      "type": "array", "maxItems": 8,
      "items": {
        "type": "object", "additionalProperties": false,
        "required": ["mention_key", "extraction_status", "facts"],
        "properties": {
          "mention_key": { "type": "string" },
          "role_in_document": { "type": "string" },
          "display_name": { "type": "string" },
          "extraction_status": { "enum": ["complete", "partial", "ambiguous"] },
          "facts": {
            "type": "array", "maxItems": 20,
            "items": {
              "type": "object", "additionalProperties": false,
              "required": ["attribute_type", "raw_value", "source_page", "source_quote", "source_locator_status"],
              "properties": {
                "attribute_type": { "enum": ["name", "alias", "dob", "document_id", "place", "relationship", "other"] },
                "raw_value": { "type": "string" },
                "source_page": { "type": "integer" },
                "source_quote": { "type": "string" },
                "source_locator_status": { "enum": ["verified", "approximate", "unavailable"] },
                "ambiguity_status": { "enum": ["none", "ambiguous", "partial", "not_found"] },
                "calendar_system": { "enum": ["gregorian", "jalali", "unknown"] },
                "identifier_type": { "enum": ["passport", "national_id", "other"] },
                "relationship_role": { "enum": ["father", "mother", "spouse", "child", "sibling", "other"] },
                "relationship_person": { "type": "string" }
              }
            }
          }
        }
      }
    }
  }
}
```

Zod mirror + server-side post-validation:
- `document_id` must equal the supplied document ID → else `MODEL_DOCUMENT_ID_MISMATCH`.
- `source_page` clamped to `1..page_count` (out of range → `source_locator_status="unavailable"`).
- Empty `source_quote` → `source_locator_status="unavailable"` (fact stored, excluded from comparison).
- `role_in_document`, `display_name`, optional fields nullable/undefined tolerated.
- `identifier_type` defaults `other` for `document_id` facts when absent.
- **Primary-subject guard (`selectPrimaryMention`):** if the model still emits
  multiple people for one document, only the primary subject mention is kept —
  most evidence-grade facts first, then a primary `name` fact, then the earliest
  entry. Extra entries are dropped (count logged, never document text).

Prompt v2 (`lib/inference/prompts.ts`, `extract_v2`) embeds TDD App. A wording plus:
**one primary subject per document** (relatives, witnesses, attestors and signatories
named only in relation to the subject do **not** become separate mentions); preserve `raw_value` exactly as written
(original script/digits, no transliteration); `[not recorded]` / blank is **not**
a fact; `relationship_role` = related person's relation to the subject;
`calendar_system="jalali"` for Persian month names; image pages →
`source_locator_status="approximate"`; JSON only.

### 7.2 Explanation (`explanation_schema_v1`)

```json
{
  "type": "object", "additionalProperties": false,
  "required": ["summary", "supporting_fact_ids", "conflicting_fact_ids", "unresolved_questions", "explanation"],
  "properties": {
    "summary": { "type": "string" },
    "supporting_fact_ids": { "type": "array", "items": { "type": "string" } },
    "conflicting_fact_ids": { "type": "array", "items": { "type": "string" } },
    "unresolved_questions": { "type": "array", "items": { "type": "string" } },
    "explanation": { "type": "string" }
  }
}
```

Input payload contains only: candidate id, mention/document labels, ranking summary,
per-group comparison states + methods, and for each fact: `{ id, attribute_type,
raw_value, source_quote, source_page }`, plus `allowed_fact_ids`. Prompt v1
(`explain_v1`) = TDD App. A explanation wording + "cite only allowed fact IDs;
supporting ids only from agree/possible groups; conflicting ids only from
conflict groups; plain text; no legal conclusions; JSON only".

Grounding validation (`lib/reconciliation/explain-grounding.ts`):
- every id in `supporting_fact_ids` / `conflicting_fact_ids` ∈ `allowed_fact_ids`
- `conflicting_fact_ids` ⊆ conflict-group fact IDs; `supporting_fact_ids` ⊆ agree/possible-group fact IDs
- `summary` 1–400 chars, `explanation` 1–1200 chars, `unresolved_questions` ≤ 5
- any failure → `explanation_status="rejected"`, `explanation=null`, `explanation_fact_ids=[]`
- success → `explanation_status="valid"`, store `explanation` (as `summary + "\n\n" + explanation`), `explanation_fact_ids` = supporting ∪ conflicting.

## 8. Pipeline, concurrency and SSE

`lib/pipeline/concurrency.ts`:

```ts
export async function mapWithConcurrency<T, R>(
  items: readonly T[], limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<Array<{ item: T; index: number; ok: true; value: R } | { item: T; index: number; ok: false; error: unknown }>>
```

Invariants: in-flight ≤ `limit`; results in input order; worker rejection never
aborts other items; `limit < 1` throws; empty input resolves `[]`.

`POST /api/cases/[caseId]/process` (`runtime="nodejs"`, `maxDuration=300`,
`dynamic="force-dynamic"`) — body `{ mode: "concurrent" | "sequential", force_reprocess?: boolean }`:

1. auth + ownership; validate body; reject if case has 0 documents (`NO_DOCUMENTS`);
   reject if a run for this case is already `running` (409 `RUN_IN_PROGRESS`).
2. Insert `processing_runs` (`running`, model_id, versions, concurrency_limit =
   mode==="sequential" ? 1 : MAX_CONCURRENT_DOCUMENTS, mode, started_at);
   case → `processing`; `case_events` `run_started`.
3. Respond `text/event-stream` (or JSON when `Accept: application/json`).
   Events (each `event: <name>\ndata: <json>\n\n`; `: ping` every 15 s):

| Event | Data |
|---|---|
| `run_started` | `{ runId, mode, documentCount, modelId, concurrencyLimit }` |
| `document_started` | `{ documentId, filename }` |
| `document_completed` | `{ documentId, filename, durationMs, mentions, facts }` |
| `document_failed` | `{ documentId, filename, errorCode, errorMessage, retryable }` |
| `stage` | `{ stage: "reconcile" \| "explain", total? }` |
| `run_completed` | `{ runId, status, durationMs, documentsCompleted, documentsFailed, candidates, conflicts, explanationsValid }` |
| `run_error` | `{ message, code }` |

4. Per doc (skipped if `completed` in a previous run and `!force_reprocess`):
   `prepareDocumentInput` → `extractDocument` → validate → `persistExtraction`
   (delete prior mentions for doc, insert mentions + facts; update doc `status`,
   `page_count`, `extraction_run_id`, `error_code`; `case_events`).
   Errors are classified (see §11), doc marked `failed`, pool continues.
5. `runReconciliation(caseId)` → `stage` event → upsert candidates + evidence.
6. `runExplanations(caseId)` → `stage` event → bounded concurrency 3 → update
   candidate explanation fields.
7. Finalize: run status `completed` | `partial` | `failed`; `completed_at`,
   `duration_ms`, metadata `{ usage, perDocument: [{documentId, durationMs, attempts, status}], counts }`;
   case status `review` (or `failed` if none completed); `case_events` `run_completed`;
   `run_completed` event; close stream.

Idempotency: re-running with `force_reprocess=false` skips completed docs;
re-running `persistExtraction` never duplicates rows (delete-then-insert per doc).

## 9. Ingestion & provenance (Phase 2)

`detectFileType(buffer)` by magic bytes: `%PDF-` → `pdf`; `89 50 4E 47 0D 0A 1A 0A`
→ `png`; `FF D8 FF` → `jpeg`; valid UTF-8 text without NUL → `txt`; else
`UNSUPPORTED_FILE_TYPE`. Extension is never trusted alone.

Limits: `documents count ≤ 12`, `size ≤ 10 MB`, `pages ≤ 3` per doc. SHA-256 hex
stored in `documents.file_sha256`; same hash already in the case → 409
`DUPLICATE_DOCUMENT` (returns existing document id).

`prepareDocumentInput` output per page: `{ page, text?, imageJpegBase64?, sourceKind }`.
- TXT → page 1 text (trimmed; empty → `EMPTY_TEXT`).
- PDF (`pdfjs-dist/legacy/build/pdf.mjs`): per page text = items joined, page
  breaks kept. If `text.trim().length < 40` → render page with
  `@napi-rs/canvas` (`createCanvas`, viewport scale `PDF_RENDER_SCALE`) → JPEG
  (quality 82) → `imageJpegBase64`; else text page.
- PNG/JPG: `sharp(buffer).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()`.

Extraction user message: header `DOCUMENT_ID: <uuid>\nFILENAME: <name>\nPAGES: 1..N`
+ for each page `--- PAGE <n> ---` followed by its text, and one
`image_url` part per image page in page order with caption text
`Page <n> (image)`. Provenance rules: text pages → `source_locator_status="verified"`,
image pages → `"approximate"` (the model cannot produce bounding boxes).

## 10. API routes (all verify user; ownership before any admin write)

| Method | Route | Request | Response |
|---|---|---|---|
| POST | `/api/cases` | `{ title: 1–200, description? }` | 201 `{ case }` |
| GET | `/api/cases` | — | `{ cases }` |
| GET | `/api/cases/[caseId]` | — | `{ case, documents, latestRun, counts }` |
| DELETE | `/api/cases/[caseId]` | — | 204 (deletes storage objects + case cascade) |
| POST | `/api/demo-case` | — | 201 `{ caseId }` — creates case + uploads 8 fixtures |
| POST | `/api/cases/[caseId]/documents` | `multipart/form-data` files[] | 201 `{ documents }` (per-file errors in `rejected[]`) |
| DELETE | `/api/cases/[caseId]/documents/[documentId]` | — | 204 (only before any completed extraction) |
| GET | `/api/cases/[caseId]/documents/[documentId]/file` | — | 302 to signed URL (60 s) |
| POST | `/api/cases/[caseId]/process` | `{ mode, force_reprocess? }` | SSE stream (or JSON `{ runId }` if `Accept: application/json`) |
| GET | `/api/cases/[caseId]/runs` | — | `{ runs }` |
| GET | `/api/cases/[caseId]/runs/[runId]` | — | `{ run, documents }` |
| GET | `/api/cases/[caseId]/mentions` | — | `{ mentions: [{…, facts: […], document}] }` |
| GET | `/api/cases/[caseId]/candidates` | — | `{ candidates: [{…, evidence: […], reviewEvents: […], mentionA, mentionB}] }` |
| POST | `/api/candidates/[candidateId]/review` | `{ action: "accepted"\|"rejected"\|"deferred"\|"reopened", note? ≤1000 }` | `{ candidate, event }`; 409 `NO_OP_TRANSITION` |
| POST | `/api/candidates/[candidateId]/explain` | — | `{ candidate }` (regenerate grounded explanation) |
| GET | `/api/cases/[caseId]/audit` | — | `{ events: case_events ∪ review_events }` chronological |
| GET | `/api/cases/[caseId]/export?format=json\|md` | — | file download |

Error body shape: `{ error: { code, message, details? } }` with proper status
(400 validation, 401, 403/404 ownership hidden as 404, 409 conflict, 422 model/schema, 500).

## 11. Error codes

`UNSUPPORTED_FILE_TYPE`, `FILE_TOO_LARGE`, `TOO_MANY_DOCUMENTS`, `TOO_MANY_PAGES`,
`DUPLICATE_DOCUMENT`, `CORRUPT_PDF`, `EMPTY_TEXT`, `NO_DOCUMENTS`, `RUN_IN_PROGRESS`,
`MODEL_TIMEOUT`, `MODEL_RATE_LIMITED`, `MODEL_SERVER_ERROR`, `MODEL_INVALID_JSON`,
`MODEL_SCHEMA_INVALID`, `MODEL_TRUNCATED`, `MODEL_DOCUMENT_ID_MISMATCH`,
`EXPLANATION_REJECTED`, `STORAGE_ERROR`, `DB_ERROR`, `NO_OP_TRANSITION`,
`UNAUTHENTICATED`, `NOT_FOUND`, `VALIDATION_ERROR`, `UNKNOWN`.
Each has a user-facing message per PRD §15 (e.g. timeout → "The model timed out
after retries. Retry this document.").

## 12. Review state machine & audit (Phase 4)

States: `needs_review` → (`accepted` → `accepted_by_reviewer`), (`rejected` →
`rejected_by_reviewer`), (`deferred` → `deferred`), (`reopened` → `needs_review`).
Allowed from any state except a transition to the same state (`409 NO_OP_TRANSITION`);
`reopened` only when state ≠ `needs_review`. Decision changes always append a new
`review_events` row (`actor_id`, `actor_email`, `action`, `note`, `previous_status`,
`new_status`, `created_at`) + update `candidate_matches.review_status` +
`case_events` (`review_<action>`). `review_events` has no UPDATE/DELETE policies.
Accepting a link is a human-approved relationship between mentions — never a
verified identity (copy + data model).

## 13. Frontend contract (Phase 4)

Routes: `/` (redirect), `/login`, `/signup`, `/cases`, `/cases/[caseId]`.
Workspace (`/cases/[caseId]`): left rail (case title, synthetic badge, documents
with status badges, mode select `concurrent|sequential`, "Run analysis" button,
run history with mode/duration); center tabs: **Evidence graph** (React Flow:
document nodes + mention nodes; candidate edges labelled by status; clicking an
edge opens the panel), **Candidates** table (sortable by score; columns: docs,
score, label, conflicts, review status), **Audit timeline**; right panel
(candidate detail: docs/roles, attribute comparison rows with raw A / raw B /
state badge + method / quote + page, score + breakdown bars, conflicts,
"AI-generated summary" with cited fact chips, review controls accept/reject/defer
+ note, per-candidate event history).
Copy rules: "Match ranking score", "Priority", "provisional hypothesis",
"AI-generated summary"; **never** "confidence", "probability", "verified
identity"; status shown with text + icon + colour; synthetic banner on every
app page: "Synthetic data demo — do not upload real client records".

## 14. Scripts (`package.json`)

```
"fixtures:generate": "node scripts/generate-fixtures.mjs"
"test": "vitest run"                "test:unit": "vitest run tests/unit"
"test:integration": "vitest run tests/integration"
"e2e": "playwright test"            "eval": "tsx scripts/eval.ts"
"bench": "tsx scripts/bench.ts"     "typecheck": "tsc --noEmit" (exists)
```
