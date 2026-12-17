# IdentityGraph

**Evidence-first identity reconciliation workspace for immigration caseworkers** — a hackathon MVP built with Next.js 16, Supabase, and a pinned open-weight vision model on Fireworks Nexus.

> **Synthetic data demo — do not upload real client records.**
> IdentityGraph produces **provisional, evidence-linked candidate relationships** between identity mentions. It does not verify identity, make legal determinations, or merge records automatically. Every link is a hypothesis for a human reviewer.

---

## What it does

Immigration case files often contain several records for the same person with inconsistent details: names transliterated or reordered differently, dates in different calendars or formats, missing fields, or genuinely different people with similar names. Document extraction alone does not answer _"are these the same person, why, and where is the proof?"_

IdentityGraph turns a small document packet into a reviewable identity evidence graph:

1. **Ingest** — TXT, text-based PDF, scanned/image-only PDF (pages rendered to images), and PNG/JPG. Files are validated by magic bytes, size, page and count limits, with SHA-256 duplicate detection; documents live in a private storage bucket.
2. **Extract** — each document is processed **concurrently** (bounded worker pool, default 4) through a **pinned open-weight model** (`accounts/fireworks/models/glm-5p3-flash`) via Fireworks Nexus using structured outputs (`response_format: json_schema`). Every fact carries `raw_value`, `source_page`, `source_quote` and a locator status (`verified` for text pages, `approximate` for image transcriptions — enforced server-side). One document failing never aborts the case.
3. **Normalize** — deterministic, versioned, non-destructive: Unicode/case/punctuation folding, a curated Persian/Dari ↔ Latin transliteration table, Jalali → Gregorian conversion with `jalaali-js` (round-trip verified; unsupported or ambiguous dates are never guessed), identifier/place/relationship rules. Raw values are never overwritten.
4. **Reconcile** — every cross-document mention pair is compared into attribute states (`agree`, `possible_equivalent`, `conflict`, `missing`, `not_comparable`) with the comparison method and evidence rows, then scored with a transparent **match ranking score** (weights: name 35 · DOB 30 · document ID 20 · place 10 · relationship 5; `ranking_v1`). The score is a priority for review — **not a probability**.
5. **Explain** — a grounded, clearly-labelled **AI-generated summary** that may cite only fact IDs supplied for that pair; unknown or out-of-group citations are rejected (with one corrective retry) and the deterministic comparison remains authoritative.
6. **Visualize** — an evidence graph (document nodes + person-mention nodes + candidate edges coloured by review status, dashed for conflicting evidence) and a side-by-side evidence panel showing raw values, normalized values, quotes, page numbers, score breakdown and conflicts.
7. **Cross-examine — Adversarial Identity Courtroom** — for any candidate, an Advocate and Prosecutor call the same pinned Fireworks model in parallel. The Advocate can cite only supporting/possible-equivalent deterministic facts; the Prosecutor can cite only conflicting/missing/not-comparable facts. A strict validator rejects unknown, duplicate, empty, or out-of-role citations. The result is an immutable, append-only record; it never mutates or merges the candidate and never replaces the human decision.
8. **Review** — a human **accepts, rejects or defers** each candidate link with an optional note. Decisions are appended to an **append-only audit trail** (`review_events` has no UPDATE/DELETE policies); the case timeline and run history record who did what, when, and with which model/mode.
9. **Export — Filing-Grade Proof Pack** — an owner-only case export records the complete chain: source document → raw and normalized fact → deterministic comparison → grounded adversarial argument → human decision → audit event. It includes model, prompt, schema, run, actor, and timestamp metadata. The proof pack is an **audit artifact, not a legal filing**.
10. **Measure** — `pnpm eval` scores the pipeline against a human-authored answer key; `pnpm bench` measures sequential vs concurrent extraction on the same fixture.

### What IdentityGraph is not

- Not an identity-verification service, not legal advice, not an eligibility or credibility decision.
- No automatic merge, no "verified identity" state anywhere in the data model, API or UI.
- Not a case-management system, document repository or form filler.

---

## Demo scenario (synthetic)

Eight fictional records in `fixtures/synthetic-case/files/` describe one person inconsistently, plus one lookalike person and one contradictory relationship claim:

| ID  | File                          | Format                   | Deliberate complication                                                              |
| --- | ----------------------------- | ------------------------ | ------------------------------------------------------------------------------------ |
| D1  | `D1-passport-extract.pdf`     | text PDF                 | Primary Latin-script name, Gregorian DOB, passport number                            |
| D2  | `D2-birth-certificate.pdf`    | scanned PDF (image-only) | Dari/Persian script name, **Jalali** DOB `۱ فروردین ۱۳۶۹` = 1990-03-21               |
| D3  | `D3-previous-application.pdf` | text PDF                 | Reordered name fields, older transliteration alias (`Mariam Rahimi`)                 |
| D4  | `D4-travel-record.txt`        | TXT                      | Abbreviated name (`M RAHIMI`), partial DOB (`1990`)                                  |
| D5  | `D5-family-attestation.pdf`   | text PDF                 | Relationship evidence (father Ahmad Rahimi), variant spelling `Rahimee`              |
| D6  | `D6-government-record.pdf`    | text PDF                 | DOB explicitly `[not recorded]`; national ID (Tazkira), not passport                 |
| D7  | `D7-second-passport.png`      | PNG                      | **Lookalike person**: DOB 1991-03-21, Herat, passport P7654321                       |
| D8  | `D8-supporting-statement.txt` | TXT                      | **Contradictory claim**: calls Ahmad Rahimi her brother (he is her father elsewhere) |

`fixtures/answer-key.json` is the human-authored ground truth (expected facts, 28 pair classifications, 140 attribute states, expected labels). It is used only by tests and `pnpm eval` — never by application runtime code and never sent to a model.

### Signature demo moment: the lookalike courtroom

The demo focuses on `D1 ↔ D7`: the names look similar, but the deterministic comparison conflicts on date of birth, place, and passport number. Clicking **Cross-examine** requests a clearly labelled Advocate/Prosecutor argument pair. When generation succeeds, the Prosecutor can call out the lookalike conflicts and cite only deterministic fact IDs. The human reviewer then rejects the provisional link, and **Export proof pack** downloads the complete source-to-audit chain. The AI informs the review; the human remains the decision-maker.

### New API routes and export format

- `POST /api/candidates/[candidateId]/cross-examine` — verifies ownership through the request-scoped RLS client, loads deterministic evidence, makes the two role-specific Fireworks calls, validates citations, and inserts one append-only cross-examination record. Model or validation failures return a useful `not_generated` or `rejected` record rather than silently replacing the deterministic comparison.
- `GET /api/cases/[caseId]/proof-pack?format=md|json` — owner-only export. `format=md` returns a human-readable Markdown audit artifact; `format=json` returns the machine-readable pack. Both are attachment downloads with `Cache-Control: no-store`.

---

## Architecture

```mermaid
flowchart LR
  UI[Next.js 16 workspace<br/>React 19 · shadcn/base-ui · React Flow] -->|cookie session| API[Route Handlers / Server Actions<br/>verify getClaims → ownership → act]
  API --> PIPE[Pipeline<br/>bounded worker pool · SSE progress]
  PIPE --> ING[Ingestion<br/>pdfjs · @napi-rs/canvas · sharp]
  PIPE --> INF[Fireworks adapter<br/>json_schema · retries · timeout]
  INF --> FW[Fireworks Nexus<br/>glm-5p3-flash · vision]
  PIPE --> RECON[Deterministic reconciliation<br/>normalization · compare · ranking_v1]
  API --> SB[(Supabase Postgres<br/>RLS on all tables)]
  API --> ST[(Supabase Storage<br/>private bucket)]
  API --> AUTH[Supabase Auth<br/>email + password]
```

**Trust boundaries:** the browser never sees `FIREWORKS_API_KEY` or `SUPABASE_SECRET_KEY` (server-only modules); the SSR client (publishable key + user cookies) enforces RLS for reads; the secret-key admin client is used only after `getClaims()` + ownership verification; model output is untrusted input validated with Zod and citation grounding.

**Key model:** `NEXT_PUBLIC_*` is never used for secrets — the publishable key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) is browser-safe, the secret key (`SUPABASE_SECRET_KEY`) is server-only. Legacy `anon` / `service_role` keys are not used.

---

## Tech stack

- **App:** Next.js 16 (App Router, `proxy.ts`), React 19, TypeScript (strict, no `any`), Tailwind CSS 4, shadcn (base-ui), React Flow 13, Zod 4
- **Data:** Supabase Postgres (10 tables, RLS, explicit grants), Supabase Auth (email + password), Supabase Storage (private bucket, 60 s signed URLs)
- **Ingestion:** `pdfjs-dist` 6 (text + page rendering), `@napi-rs/canvas`, `sharp`
- **Dates:** `jalaali-js` 2.0.1 (pinned, round-trip verified)
- **Inference:** Fireworks Nexus — OpenAI-compatible `POST /inference/v1/chat/completions`, pinned `accounts/fireworks/models/glm-5p3-flash`, `response_format: json_schema`, `temperature: 0`; used for extraction, explanations, and the two-call adversarial cross-examination
- **Testing:** Vitest (unit + integration), Playwright (E2E)

---

## Getting started

Prerequisites: Node 22+, pnpm, a Supabase project, and a Fireworks API key with access to the pinned model.

```bash
pnpm install
```

### 1. Environment

Copy `.env.example` to `.env.local` (or `.env`) and fill in:

| Variable                                                                                                                                            | Purpose                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `FIREWORKS_API_KEY`                                                                                                                                 | Server-only Fireworks key                                                            |
| `FIREWORKS_MODEL_ID`                                                                                                                                | **Pinned** model id — `accounts/fireworks/models/glm-5p3-flash` (must not be `auto`) |
| `FIREWORKS_BASE_URL`                                                                                                                                | `https://api.fireworks.ai/inference/v1`                                              |
| `NEXT_PUBLIC_SUPABASE_URL`                                                                                                                          | Supabase project URL                                                                 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`                                                                                                              | Publishable key (`sb_publishable_…`) — browser-safe, RLS enforced                    |
| `SUPABASE_SECRET_KEY`                                                                                                                               | Secret key (`sb_secret_…`) — **server-only**, never `NEXT_PUBLIC_*`                  |
| `MAX_DOCUMENTS_PER_CASE`, `MAX_FILE_SIZE_MB`, `MAX_PAGES_PER_DOCUMENT`, `MAX_CONCURRENT_DOCUMENTS`, `MODEL_REQUEST_TIMEOUT_MS`, `MODEL_MAX_RETRIES` | Optional processing limits (defaults 12 / 10 / 3 / 4 / 60000 / 2)                    |

### 2. Database

In the Supabase SQL editor (fresh project), run in order:

1. `supabase/migrations/0001_init.sql` — enums, 9 tables, indexes, RLS policies, grants, private `documents` bucket
2. `supabase/migrations/0002_single_running_run.sql` — one running analysis per case (race guard)
3. `supabase/migrations/0003_harden_rls_auto_enable.sql` — revokes API-role `EXECUTE` on Supabase's auto-RLS helper (clears the Security Advisor `rls_auto_enable` warnings)
4. `supabase/migrations/0004_cross_examinations.sql` — append-only `cross_examinations` table, owner-only `SELECT`/`INSERT` policies, and no authenticated `UPDATE`/`DELETE` policies

Auth settings: **Email** provider enabled, **Confirm email off** (frictionless demo sign-up), Site URL `http://localhost:3000` locally; set the Vercel production URL as the Site URL after deployment. On the Supabase Free plan, leaked-password protection is plan-gated and recorded as an accepted risk for this synthetic-data MVP.

### 3. Run

```bash
pnpm dev          # http://localhost:3000
```

Sign up → **Load synthetic demo case** → **Run analysis** (Concurrent) → inspect the evidence graph → open a candidate → **Cross-examine** → Accept / Reject / Defer → **Export proof pack** → check the Audit timeline.

### 4. Deploy (Vercel)

1. Import the GitHub repository into Vercel.
2. Add the Production environment variables listed in the table above (the `NEXT_PUBLIC_*` values are browser-safe; keep `FIREWORKS_API_KEY` and `SUPABASE_SECRET_KEY` server-only).
3. Deploy. The processing route runs on the Node.js runtime with `maxDuration = 300` and bounded concurrency 4.
4. In Supabase → Authentication → URL Configuration, set **Site URL** to the Vercel production URL and add it to **Redirect URLs**.

---

## Scripts

| Command                                    | What it does                                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `pnpm dev` / `pnpm build` / `pnpm start`   | Next.js dev / supported webpack production build / serve                                         |
| `pnpm typecheck` / `pnpm lint`             | TypeScript strict check / ESLint                                                                 |
| `pnpm test`                                | Vitest: unit + integration (35 files, 224 tests)                                                 |
| `pnpm test:unit` / `pnpm test:integration` | Test subsets                                                                                     |
| `pnpm e2e`                                 | Playwright E2E (starts `pnpm dev`; runs real Supabase + Fireworks)                               |
| `pnpm eval`                                | Runs the real pipeline in-process on the 8 fixtures and writes `plans/evidence/eval-report.json` |
| `pnpm bench`                               | Sequential vs concurrent extraction benchmark → `plans/evidence/bench-report.json`               |
| `pnpm smoke:extract <file>`                | Live single-document extraction smoke test                                                       |
| `pnpm fixtures:generate`                   | Regenerates the 8 synthetic fixture files from `fixtures/synthetic-case/source/`                 |

The `build` script uses Next.js 16’s supported `next build --webpack` opt-in. The default local Turbopack build is blocked by the sandbox’s local port-binding restriction, so project verification uses the webpack production build.

---

## Evaluation (real run, 17 Dec 2026)

`pnpm eval` — 8/8 documents extracted on the first attempt (29.8 s total), pinned `glm-5p3-flash`:

| type         | expected | extracted | matched | precision | recall |    f1 |
| ------------ | -------: | --------: | ------: | --------: | -----: | ----: |
| name         |        8 |         8 |       8 |      100% |   100% | 1.000 |
| alias        |        2 |         2 |       2 |      100% |   100% | 1.000 |
| dob          |        7 |         7 |       7 |      100% |   100% | 1.000 |
| document_id  |        5 |         5 |       5 |      100% |   100% | 1.000 |
| place        |        7 |         7 |       7 |      100% |   100% | 1.000 |
| relationship |        5 |         5 |       5 |      100% |   100% | 1.000 |

- Provenance valid rate **100%** · unexpected facts **0**
- Attribute-state accuracy **140/140** · review-label accuracy **28/28**
- Same-person recall **14/15** (the one miss is `D4|D6`, deliberately `insufficient_evidence` — an abbreviated name with a partial year and no comparable identifier)
- Lookalike false positives **0/7** · conflict detection **10/10** · unresolved handling **3/3 flagged, 0 auto-accepted**

Full report: `plans/evidence/eval-report.json`.

**Sequential vs concurrent benchmark** (`pnpm bench`, same 8 documents, same model and prompt, warm-up excluded):

| mode                 | wall time | observed speedup |
| -------------------- | --------: | ---------------: |
| sequential (limit 1) | 29,646 ms |                — |
| concurrent (limit 4) |  9,995 ms |        **2.97×** |

Report: `plans/evidence/bench-report.json`. Provider queueing, rate limits and network latency affect the result; numbers are observed, not predicted.

---

## Safety, privacy & limitations

- **Synthetic data only.** Every fixture is fictional and watermarked; the UI shows a persistent warning banner. Delete-case removes stored files and cascades database rows.
- **Hosted inference.** Extraction, explanation, and adversarial cross-examination calls go to Fireworks Nexus over synthetic demo content. Do not describe or use this as on-device or private inference for real records.
- **No verified identities.** Labels describe evidence state (`high_support_needs_review`, `mixed_evidence_needs_review`, `insufficient_evidence`, `conflicting_evidence`); the ranking score is a priority, not a probability.
- **Adversarial AI is review support.** Advocate and Prosecutor arguments are clearly labelled AI-generated, role-restricted, citation-validated, append-only, and never a review decision. The human reviewer remains the only decision-maker.
- **Proof packs are audit artifacts.** They preserve raw and normalized values and the full source-to-human-decision chain, but they are not legal filings and contain no legal advice or eligibility determination.
- **Narrow scope by design.** One non-Gregorian calendar (Jalali) with a curated transliteration table for fixture vocabulary; text-first ingestion with vision for scanned pages; bounded documents (12) and pages (3). Broad language, script, calendar and OCR/handwriting coverage is out of scope for the MVP.
- **Not legal advice.** No eligibility, credibility, fraud or case-outcome determinations.

---

## Repository map

```
app/                 Next.js routes: (auth) login/signup, (app) cases + workspace, /api route handlers
components/          UI: app shell, auth forms, cases list/dialogs, workspace (graph, table, detail, review, audit, runs)
lib/
  ingestion/         hybrid TXT / text-PDF / scanned-PDF / image preparation
  inference/         Fireworks adapter, prompts, Zod schemas, extraction + grounded explanation + adversarial cross-examination
  normalization/     deterministic text, transliteration, Jalali dates, names, identifiers, places, relationships
  reconciliation/    comparison engine, ranking_v1, candidate generation, persistence, grounding, breakdown reader, cross-examination grounding
  pipeline/          bounded concurrency, run orchestration, persistence, SSE events, explanation stage
  data/              Supabase data access (cases, documents, runs, mentions, candidates, cross-examinations, audit, storage)
  proof-pack.ts      pure source → fact → comparison → AI review → human decision → audit pack builder
  supabase/          typed Database, browser/SSR/proxy/admin clients
  review.ts          review state machine + append-only audit events
proxy.ts             Next 16 session refresh + route guards
supabase/migrations/ 0001_init.sql–0004_cross_examinations.sql
fixtures/            8 synthetic documents (source + generated files), answer-key.json
scripts/             eval.ts, bench.ts, smoke-extract.ts, check-rls.ts, generate-fixtures.mjs
tests/               unit/, integration/, e2e/, fixtures/
docs/                product overview, PRD, technical design
plans/               master implementation plan, contracts, phase plans, evidence reports, demo script
```

---

## Hackathon notes

- **Event:** Fireworks Ultra Fast Buildathon — **Indie** track
- **Model option:** Fireworks-hosted **open-weight-only**; pinned model `accounts/fireworks/models/glm-5p3-flash` via Nexus (no router, no closed fallback)
- **Coding agent:** Codex
- **Evidence:** `plans/evidence/eval-report.json`, `plans/evidence/bench-report.json`, `plans/evidence/dod-signoff.md`, `plans/evidence/security-review.md`
- **Demo moment:** D1 ↔ D7 adversarial cross-examination, human rejection, and proof-pack export
- **Demo script:** `plans/demo-script.md`
- **Docs:** [`docs/01-project-overview.md`](./docs/01-project-overview.md) · [`docs/02-product-requirements.md`](./docs/02-product-requirements.md) · [`docs/03-technical-design.md`](./docs/03-technical-design.md) · [`plans/`](./plans/README.md)
