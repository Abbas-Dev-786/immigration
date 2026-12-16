# IdentityGraph — Master Implementation Plan

**Version:** 1.0
**Created:** 16 December 2026 (IST)
**Hard deadline:** Sun 20 Dec 2026, 11:59 PM PST = **Mon 21 Dec 2026, 1:29 PM IST**
**Working window:** ~4.5 days
**Status:** Phase 0 complete; Phase 1 ready to start

---

## 1. What we are building (one page)

**IdentityGraph** is an evidence-first identity reconciliation workspace for
immigration caseworkers, built as the hackathon MVP for the Fireworks Ultra Fast
Buildathon (Indie track, Fireworks-hosted open-weight-only model option).

A reviewer uploads a small packet of synthetic documents. The system:

1. **Ingests** TXT, text-based PDF, scanned PDF (image-only), and PNG/JPG.
2. **Extracts** person mentions and identity facts (name, alias, DOB, document
   identifier, place, basic relationship) with the pinned open-weight vision
   model **`accounts/fireworks/models/glm-5p3-flash`** via Fireworks Nexus,
   concurrently with a bounded worker pool (default 4).
3. **Normalizes** deterministically: Unicode/case/punctuation, a curated
   Persian/Dari ↔ Latin transliteration table, Jalali (Solar Hijri) → Gregorian
   conversion with `jalaali-js`, identifier/place/relationship normalization.
   Raw values are immutable.
4. **Reconciles** all cross-document mention pairs into attribute states
   (`agree`, `possible_equivalent`, `conflict`, `missing`, `not_comparable`)
   and a transparent 0–100 **match ranking score** (never "confidence") with a
   review label (`high_support_needs_review`, `mixed_evidence_needs_review`,
   `insufficient_evidence`, `conflicting_evidence`).
5. **Explains** each candidate with a model-generated summary that may cite
   only supplied fact IDs (citation-validated; rejected if it hallucinates).
6. **Visualizes** the evidence graph (document + mention nodes, candidate edges)
   with a side-by-side evidence panel showing raw values, normalized values,
   quotes, page numbers, score breakdown and conflicts.
7. **Reviews**: a human accepts, rejects or defers each candidate; every
   decision is appended to an append-only audit trail.
8. **Proves** the concurrency story: sequential vs concurrent latency is
   measured on the same 8-document fixture and shown in the app.

**Non-negotiables (from `docs/01-project-overview.md` §8, §11 and PRD §3):**

- Not an identity verifier, not legal advice, not a case-management system.
- No automatic merge, no "verified identity" state anywhere.
- Every evidence-grade fact has document ID + page + quote + raw value.
- Synthetic data only; visible warning against uploading real client records.
- Model for interpretation, deterministic code for facts.
- Explicit pinned model ID; no router (`auto`), no closed-model fallback.

**The demo fixture (`fixtures/synthetic-case/`):** 8 fictional records —
D1 passport extract (text PDF), D2 birth certificate (scanned PDF, Dari script,
Jalali DOB `۱ فروردین ۱۳۶۹` = 1990-03-21), D3 previous application (text PDF,
reordered name + alias `Mariam Rahimi`), D4 travel record (TXT, `M RAHIMI`,
partial DOB `1990`), D5 family attestation (text PDF, `Rahimee` variant,
daughter of Ahmad Rahimi), D6 government record (text PDF, DOB `[not recorded]`,
national ID), D7 second passport (PNG, lookalike person: 1991-03-21, Herat,
P7654321), D8 supporting statement (TXT, contradictory claim: Ahmad Rahimi is
her *brother*). Ground truth: `fixtures/answer-key.json` — 15 same-person
pairs, 6 deliberately unresolved pairs (all involving D8), 7 different-person
pairs (all involving D7), plus expected attribute states for all 28 pairs and
expected review labels for ranking config v1.

---

## 2. Evidence base (why every decision below exists)

Full register with IDs in `01-skills-and-evidence-register.md`. Summary:

| Source | What it dictates |
|---|---|
| `docs/01-project-overview.md` §8–§11 | In/out of scope, success criteria, risks, product principles |
| `docs/02-product-requirements.md` FR-01…FR-13 | Functional scope: case creation, upload, extraction, normalization, candidates, comparison/ranking, explanation, graph, review, audit, progress/failures, transparency, export |
| `docs/02-product-requirements.md` §15, §16, §20 | Error handling matrix, testing strategy, Definition of Done |
| `docs/03-technical-design.md` §2, §4–§20 | Architecture principles, data model, Nexus integration, ingestion, normalization, ranking, grounding, API, frontend, security, tests, DoD |
| `fixtures/answer-key.json` | Human ground truth for evaluation and tests (never a model input) |
| Hackathon rules (verified 16 Dec 2026) | Deadline, new project, Nexus meaningful use, open-weight-only option, public repo, HackerSquad demo video with human speaker, private Nexus usage proof, honest evidence |
| Fireworks Nexus docs (verified) | `POST https://api.fireworks.ai/inference/v1/chat/completions`; Bearer auth; `response_format: {type:"json_schema", json_schema:{name, schema}}`; JSON-schema subset (no external `$ref`); structured outputs disable reasoning; check `finish_reason === "length"`; GLM 5.3 Flash is vision-capable, 1M ctx, serverless |
| Supabase skill v0.1.2 (`.agents/skills/supabase/SKILL.md`) | Publishable key in browser, secret key server-only; Next 16 `proxy.ts`; `getClaims()`; RLS on every `public` table; `TO authenticated` + ownership predicate; UPDATE needs USING + WITH CHECK; `(select auth.uid())`; no `SECURITY DEFINER` in `public`; explicit Data API grants; append-only via absent UPDATE/DELETE policies; pin versions + commit lockfile |
| Supabase Postgres best practices v1.1.1 | Index every FK column; least-privilege grants; RLS performance patterns |
| Current scaffold + `.env` (inspected 16 Dec) | Next 16.4.6, React 19.3.1, Tailwind 4, shadcn "base-luma" (`@base-ui/react` primitives, `cn` from `cn`), no `src/`, alias `@/*` → repo root; env has `FIREWORKS_*`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`; **extra runtime deps not yet installed** |

---

## 3. Locked technical decisions

| # | Decision | Rationale / source |
|---|---|---|
| D1 | Next.js 16 App Router + TypeScript strict + Tailwind 4 + shadcn (base-ui) as scaffolded | Existing scaffold; TDD §3 |
| D2 | Supabase Postgres + Storage (`documents` private bucket) + Supabase Auth email/password via `@supabase/ssr` | User decision; Supabase skill |
| D3 | **Key model:** `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for browser/SSR (RLS enforced); `SUPABASE_SECRET_KEY` server-only (`import "server-only"`) for pipeline writes, storage uploads/signed URLs, review events, demo seeding — always after verifying caller with `getClaims()` | Supabase skill + docs; legacy anon/service_role removed from `.env` |
| D4 | Next 16 **`proxy.ts`** at repo root calls `supabase.auth.getClaims()`; redirects unauthenticated `/cases*` → `/login`, authenticated `/login|/signup` → `/cases` | Supabase Next.js docs (Next 16 renamed middleware → proxy) |
| D5 | Processing runs **inside one Node route** `POST /api/cases/[caseId]/process` (`runtime="nodejs"`, `maxDuration=300`) with a bounded worker pool (`mapWithConcurrency`, limit from `MAX_CONCURRENT_DOCUMENTS`, default 4) and **SSE progress stream**; polling fallback `GET /api/cases/[caseId]/runs/[runId]` | TDD §7.5; serverless-safe; local + Vercel Fluid compute |
| D6 | Model calls: raw `fetch` to `${FIREWORKS_BASE_URL}/chat/completions` (no SDK), pinned `FIREWORKS_MODEL_ID` (validate ≠ `auto`), `response_format` json_schema, `temperature: 0`, `max_tokens: 4096`, `AbortSignal.timeout`, retries (max 2, exponential backoff + jitter on 429/5xx/timeout/truncation) | TDD §7.1–7.4; Fireworks docs |
| D7 | Hybrid ingestion: TXT → text; text PDF → per-page text via `pdfjs-dist`; page with < 40 chars → render page image (`pdfjs-dist` + `@napi-rs/canvas`) → JPEG → vision part; PNG/JPG → validate magic bytes → `sharp` resize/compress → JPEG data URL. One model call per document, pages labelled | User decision (Q5); TDD §8 |
| D8 | Deterministic normalization + comparison + scoring in pure, unit-tested modules; curated transliteration table for fixture vocabulary; `jalaali-js` for Jalali conversion; scoring config **ranking_v1** (see contracts doc) | TDD §9–§10; answer key labels |
| D9 | Explanation: second model call per candidate with only fact IDs, excerpts, states; Zod-validated; every cited fact ID must belong to the candidate pair, else `explanation_status="rejected"` and deterministic-only display | TDD §11; PRD FR-07 |
| D10 | Review state machine (`needs_review`, `accepted_by_reviewer`, `rejected_by_reviewer`, `deferred`; actions accepted/rejected/deferred/reopened) + append-only `review_events` (no UPDATE/DELETE policies) + `case_events` timeline | PRD FR-09/FR-10; Supabase skill |
| D11 | Auth: server actions for login/signup/signout (`@supabase/ssr` server client), email + password, Confirm-email OFF for the demo, open sign-up; middleware-protected `/cases`; each user can only see their own cases via RLS | User decision (Q4); Supabase docs |
| D12 | Per-user demo: "Load synthetic demo case" creates the 8-doc case in the signed-in user's workspace from committed fixtures (`POST /api/demo-case`) | User decision (Q6) |
| D13 | UI: clean light professional workspace — left rail (documents + run controls), center tabs (Evidence graph / Candidates table / Audit timeline), right panel (candidate evidence + review). Text labels + icons alongside colour. Never the word "confidence" | PRD §13; TDD §13; user decision (Q9) |
| D14 | Vercel deploy (Fluid compute, `maxDuration=300`), env vars set in Vercel dashboard; Cloudflare not pursued | User decision (Q3), recommendation accepted |
| D15 | Verification is evidence-based: every phase has a gate with exact commands and an artifact in `plans/evidence/` | User request; TDD §16 |

---

## 4. Target architecture

```mermaid
flowchart TD
  subgraph Browser
    UI[Case workspace UI<br/>React 19 + shadcn + React Flow]
    SSE[SSE reader / polling]
  end

  subgraph "Next.js 16 server (Node runtime)"
    PROXY[proxy.ts<br/>getClaims session refresh + route guard]
    AUTH[Server actions: login / signup / signout]
    API[Route handlers /api/*<br/>verify user → check ownership → act]
    PIPE[lib/pipeline/run.ts<br/>bounded worker pool + reconciliation + explanations]
    ING[lib/ingestion/*<br/>validate · txt · pdfjs · canvas · sharp]
    NORM[lib/normalization/*<br/>names · translit · dates/Jalali · ids · places · relationships]
    RECON[lib/reconciliation/*<br/>compare · score v1 · candidates · grounding]
    INF[lib/inference/*<br/>fireworks.ts · prompts.ts · schemas.ts]
  end

  subgraph External
    FW[Fireworks Nexus<br/>POST /inference/v1/chat/completions<br/>glm-5p3-flash · json_schema · vision]
    SB[(Supabase Postgres<br/>RLS · 9 tables)]
    ST[(Supabase Storage<br/>private bucket documents)]
    SBA[Supabase Auth<br/>email + password]
  end

  UI --> PROXY --> API
  UI --> SSE --> API
  AUTH --> SBA
  API --> SB
  API --> ST
  API --> PIPE
  PIPE --> ING --> INF --> FW
  PIPE --> NORM --> RECON
  RECON --> SB
  PIPE --> SB
```

**Trust boundaries (TDD §4):** browser is untrusted (never sees secret key or
Fireworks key); server validates all uploads and all model output; Fireworks
receives only synthetic demo content; model output is untrusted data, never
executed; originals and interpretations stored separately.

**Run lifecycle (concurrent mode, 8 docs):**
1. `POST /api/cases/:id/process` verifies session + ownership → creates
   `processing_runs` row (`running`, model/prompt/schema/norm/ranking versions,
   concurrency, mode) → case status `processing` → SSE `run_started`.
2. `mapWithConcurrency(docs, 4)` — per doc: `prepareDocumentInput` → Fireworks
   extraction → Zod validate → persist mentions + facts (idempotent, replaces
   prior extraction for that doc) → `document_completed|failed` SSE → continue.
3. `runReconciliation(caseId)` — deterministic compare/score/upsert candidates +
   evidence (`stage` SSE). Review decisions preserved across re-runs.
4. `runExplanations(caseId)` — bounded (3) grounded explanation calls; invalid
   citations rejected.
5. Run row → `completed` (all docs ok) | `partial` (≥1 ok, ≥1 failed) |
   `failed` (none ok); case → `review`; `run_completed` SSE with totals.

---

## 5. Module map (what gets created, by phase)

```
proxy.ts                                   P1
app/
  layout.tsx (modify: Toaster)             P1
  page.tsx (redirect)                      P1
  login/page.tsx, signup/page.tsx          P1
  auth/signout/route.ts                    P1
  (app)/layout.tsx                         P1
  (app)/cases/page.tsx                     P1
  (app)/cases/[caseId]/page.tsx            P1 (shell) → P4 (workspace)
  api/cases/route.ts                       P1
  api/cases/[caseId]/route.ts              P1
  api/demo-case/route.ts                   P1
  api/cases/[caseId]/documents/route.ts    P1 (upload) → P2 (validation wiring)
  api/cases/[caseId]/documents/[documentId]/route.ts        P1
  api/cases/[caseId]/documents/[documentId]/file/route.ts   P1
  api/cases/[caseId]/process/route.ts      P2
  api/cases/[caseId]/runs/route.ts         P2
  api/cases/[caseId]/runs/[runId]/route.ts P2
  api/cases/[caseId]/mentions/route.ts     P2
  api/cases/[caseId]/candidates/route.ts   P3/P4
  api/candidates/[candidateId]/review/route.ts   P4
  api/candidates/[candidateId]/explain/route.ts  P4
  api/cases/[caseId]/audit/route.ts        P4
  api/cases/[caseId]/export/route.ts       P4
lib/
  env.ts, constants.ts, types.ts           P1
  supabase/server.ts, client.ts, admin.ts, proxy-client.ts   P1
  auth.ts (requireUser, requireCaseOwner)  P1
  data/cases.ts, documents.ts, runs.ts, mentions.ts, candidates.ts, audit.ts, storage.ts  P1→P4
  audit.ts                                 P1
  inference/fireworks.ts, prompts.ts, schemas.ts, extract.ts, explain.ts   P2/P4
  ingestion/validate.ts, prepare.ts, pdf.ts, image.ts, text.ts   P2
  normalization/*                          P3
  reconciliation/*                         P3
  pipeline/concurrency.ts, run.ts, persist.ts, explain-run.ts, demo.ts   P1/P2/P3/P4
  review.ts (state machine)                P4
  labels.ts (human labels, no "confidence") P4
components/
  app-shell.tsx, auth/*-form.tsx           P1
  cases/* (list, create dialog, demo button, delete dialog)  P1
  workspace/* (workspace, document-rail, process-controls, evidence-graph,
               candidate-table, candidate-detail, attribute-comparison,
               review-controls, audit-timeline, run-history, state-badge)  P4
scripts/
  generate-fixtures.mjs, render-doc.swift  (exists)
  bench.ts                                 P5
  eval.ts                                  P5
tests/
  unit/*.test.ts                           P1–P4
  integration/*.test.ts                    P2–P4
  e2e/*.spec.ts                            P4–P5
  fixtures/extraction-snapshot.json           P3 (deterministic extraction snapshot)
vitest.config.ts, playwright.config.ts     P1/P4
plans/evidence/*                           every phase
```

---

## 6. Phase overview

| Phase | Goal | Key deliverables | Gate (evidence) | Effort |
|---|---|---|---|---|
| **1 — Foundations** | A signed-in user can create, list, delete cases and load the synthetic demo packet | env validation; 4 Supabase clients; `proxy.ts`; login/signup/signout; app shell + synthetic banner; cases CRUD API + UI; upload + storage + signed URL; demo loader (8 fixtures); vitest configured | `pnpm typecheck` + unit tests (env, case validation) + build + scripted RLS isolation check (user B cannot read user A's case) + manual smoke → `phase-01-gate.md` | ~3–4 h |
| **2 — Ingestion + extraction** | One click processes all 8 docs concurrently into validated, provenance-linked facts | magic-byte validation; TXT/text-PDF/scanned-PDF/PNG prep; Fireworks adapter (json_schema, retries, timeout, finish_reason guard); extraction prompt + schema; `mapWithConcurrency`; SSE process route; per-doc persistence; run lifecycle; doc status UI | unit (validation, concurrency, schema) + integration (mocked Fireworks: retry/timeout/truncation/invalid/failure isolation/idempotency) + **live run on demo case: 8/8 completed, facts have page + quote** → `phase-02-gate.md` | ~5 h |
| **3 — Normalization + reconciliation** | Deterministic states + ranking v1 reproduce the answer key for all 28 pairs | name/transliteration/date/Jalali/id/place/relationship modules; comparison engine; scoring config v1; candidate generation + persistence; evidence rows | unit: normalization + dates + scoring + **28-pair matrix vs `answer-key.json` states & labels (from saved extraction snapshot)** + integration candidate creation → `phase-03-gate.md` | ~4 h |
| **4 — Explanation + graph + review UI** | A reviewer can inspect evidence, see the graph, accept/reject/defer with audit | explanation call + citation grounding; candidates/review/explain/audit/export APIs; state machine; workspace UI (graph, table, detail panel, raw/normalized/quotes, score breakdown, AI-summary label, review controls, audit timeline, run history); accessibility pass | unit (grounding, transitions) + integration (review audit) + Playwright E2E: signup → load demo → run → accept D1–D2 → reject D7 link → defer D5–D8 → audit persists after reload → `phase-04-gate.md` | ~6 h |
| **5 — Evaluation + benchmark + demo** | Numbers, not claims: answer-key metrics + real sequential-vs-concurrent timings + polished demo | `scripts/eval.ts` → `eval-report.json`; `scripts/bench.ts` → `bench-report.json`; run-history panel; demo script; empty/loading/error states; fix any false matches | eval report (state accuracy, label accuracy, extraction P/R, provenance rate, lookalike FPR, conflict detection) + bench report (real ms, speedup) + green E2E → `phase-05-gate.md` | ~3 h |
| **6 — Hardening + deploy + submission** | Safe, deployed, submittable | OWASP security review; Supabase advisors; rate/size guards; Vercel deploy + env; production smoke; README; submission pack (repo, video outline, Nexus proof instructions, track/model option); DoD sign-off | `pnpm build` clean + security findings resolved + deployed URL smoke + DoD table signed → `phase-06-gate.md`, `dod-signoff.md` | ~3 h |

Dependency graph:

```mermaid
flowchart LR
  P0[Phase 0 ✓] --> P1[1 Foundations] --> P2[2 Ingestion + Extraction] --> P3[3 Normalization + Reconciliation] --> P4[4 Explanation + Graph + Review UI] --> P5[5 Evaluation + Benchmark + Demo] --> P6[6 Hardening + Deploy + Submission]
```

Mapping to the TDD's five-day schedule (TDD §17): our Phase 1 ≈ TDD Phase 1;
Phase 2 ≈ TDD Phase 2; Phase 3 ≈ TDD Phase 3; Phase 4 ≈ TDD Phase 4;
Phases 5–6 ≈ TDD Phase 5 plus deployment/submission work.

---

## 7. Phase gates (definition of "done" per phase)

**G1 — Foundations.** `pnpm typecheck` clean; `pnpm build` succeeds; unit tests
for env + case validation green; login → `/cases` works; case create/list/delete
works; demo loader creates 8 documents; signed URL opens D1; RLS isolation
proven (second user cannot read first user's case via REST with their own JWT).

**G2 — Ingestion + extraction.** All mocked-Fireworks integration tests green
(429 retry, timeout retry, truncation retry, invalid JSON → failure, schema
failure → no persist, one doc fails → run `partial`, retry idempotent); live
demo run reports 8/8 `completed`; every persisted fact has `source_page`,
`source_quote`, `raw_value`; `processing_runs` row records model ID, prompt/
schema versions, mode, concurrency, duration; SSE progress observed.

**G3 — Normalization + reconciliation.** Unit tests green for names, Jalali
(1 Farvardin 1369 → 1990-03-21 and neighbours), partial dates, identifiers,
places, relationships; **from the saved extraction snapshot**, the engine
reproduces all 28 `expected_attribute_states` and all 28
`expected_review_labels_v1` in `fixtures/answer-key.json`; candidate rows
canonical-ordered (`mention_a_id < mention_b_id`), unique, with evidence rows.

**G4 — Explanation + graph + review UI.** Citation validation unit tests green
(unknown id rejected, wrong-group id rejected, valid passes); review transition
tests green; E2E: signup → load demo → run concurrent → graph shows edges →
accept a supported link → reject lookalike → defer D5–D8 → audit timeline shows
all three events with actor/timestamps → reload persists state → raw values and
quotes visible; UI copy contains no "verified identity"/"confidence"; colour
never the only signal.

**G5 — Evaluation + benchmark + demo.** `plans/evidence/eval-report.json`
exists with: extraction P/R per attribute type, provenance validity rate,
state accuracy, label accuracy, same-person link recall, lookalike
false-positive rate, conflict detection accuracy; `bench-report.json` has real
sequential and concurrent wall-clock times from the same fixture/model/prompts;
demo script fits a 2-minute video; all E2E green.

**G6 — Hardening + deploy + submission.** `pnpm build` clean; security review
findings resolved or explicitly accepted with rationale; Supabase advisors
clean; Vercel deployment live with env vars and smoke-tested (signup → demo →
run → review); README complete; submission pack ready (public repo, HackerSquad
video, track/coding-agent/model-option info, private Nexus usage-proof
instructions); every PRD §20 DoD box ticked with evidence.

---

## 8. Execution timeline (IST; deadline Mon 21 Dec 1:29 PM)

| Window | Work | Buffer |
|---|---|---|
| Tue 16 Dec (night) | Phase 1: env, clients, proxy, auth, shell, cases, upload, demo loader | — |
| Wed 17 Dec (AM) | Phase 2: ingestion + Fireworks adapter + SSE process + live 8-doc run | 2 h |
| Wed 17 Dec (PM) | Phase 3: normalization + comparison + scoring + 28-pair matrix | 2 h |
| Thu 18 Dec | Phase 4: explanation grounding + APIs + graph/panel/review UI | 3 h |
| Fri 19 Dec | Phase 4 E2E + accessibility pass + fix defects | 2 h |
| Sat 20 Dec (AM) | Phase 5: eval + bench + demo script + polish | 2 h |
| Sat 20 Dec (PM) | Phase 6: security review + Vercel deploy + production smoke | 2 h |
| Sun 21 Dec (AM) | Submission pack: repo cleanup, README, video record, Nexus usage proof, DoD sign-off | 4 h before deadline |

Schedule is a planning aid, not a promise (TDD §17): **prioritise end-to-end
reliability over adding every feature.** If time slips, cut in this order:
images beyond fixture set → explanation regeneration button → export →
run-history UI extras. Never cut: provenance, grounding validation, append-only
audit, synthetic warning, pinned model.

---

## 9. Risk register

| ID | Risk | Impact | Mitigation | Trigger / fallback |
|---|---|---|---|---|
| R1 | Sandbox has no network → I cannot run `pnpm add`, dev server, live Fireworks/Supabase calls | High | User runs installs/dev server/SQL; I write code + tests; gates that need network are run by user and recorded in `plans/evidence/` | If user unavailable: keep building with mocked tests; queue live gates |
| R2 | Extra deps not yet installed (`@supabase/supabase-js`, `@supabase/ssr`, `zod`, `p-limit`, `@xyflow/react`, `pdfjs-dist`, `@napi-rs/canvas`, `sharp`, `jalaali-js`, `tsx`, `vitest`, `@playwright/test`) | High | First action of Phase 1: user runs the exact `pnpm add` block | Build files first; `typecheck` gate waits for install |
| R3 | Model variability / schema drift | High | Pinned model, `temperature 0`, `json_schema` response_format, Zod validation, retry on truncation, saved extraction snapshot for deterministic tests, answer-key eval | If model misses facts: tune prompt v1→v2, record change; never edit answer key silently |
| R4 | Vision/Dari accuracy (D2, D7) | Medium | Render at 900×1200, GeezaPro shaping verified; prompt asks for exact transcription; `source_locator_status: approximate` for images | If transcription poor: include text+image hybrid? (D2 has no text layer) → regenerate image at higher size |
| R5 | Serverless duration limits | Medium | One route with `maxDuration=300`, per-doc timeout 60 s, concurrency 4 → 8 docs ≈ 2 waves; SSE + polling fallback | If Vercel plan caps lower: reduce per-doc timeout or move to client-orchestrated per-doc calls (documented alternative) |
| R6 | Fireworks rate limits / spend | Low–Med | Retry with jitter, concurrency cap 4, explanation concurrency 3, max_tokens caps, 28 candidates max | On 429: reduce concurrency for remainder of run |
| R7 | Calendar conversion error | High (false agreement) | `jalaali-js` pinned, round-trip unit tests with known vectors, unsupported/ambiguous → `not_comparable` | Fail closed: never guess |
| R8 | Transliteration over-confidence | Medium | Table is curated + method-labelled; transliteration match is only `possible_equivalent` (partial credit 0.6), never `agree` | Add tokens to table only with tests |
| R9 | shadcn v4 base-ui APIs differ from Radix examples (no `asChild`, `render` prop, `@base-ui/react`) | Medium | Read `components/ui/*` + shadcn skill before composing; prefer simple primitives | Fallback to plain HTML elements styled with Tailwind where base-ui friction is high |
| R10 | Next 16 `proxy.ts` / `cookies()` async API changes | Medium | Follow current docs (verified): `await cookies()`, `export async function proxy`, `getClaims()` | If auth refresh misbehaves: `systematic-debugging` skill, check Supabase docs |
| R11 | Scope creep | Medium | Phase gates; out-of-scope list below; cut order in §8 | Reject any feature not traceable to an FR |
| R12 | Submission gaps (video, Nexus proof, public repo) | High | Phase 6 checklist; evidence folder; track/model option text drafted in advance | Reserve Sun 21 Dec morning |

---

## 10. Cross-cutting quality standards

- **Types:** strict TS, no unjustified `any`, shared domain types in `lib/types.ts`.
- **Validation:** Zod at every boundary — env (`lib/env.ts`), request bodies,
  model responses (`lib/inference/schemas.ts`), upload metadata.
- **Determinism:** normalization/comparison/scoring are pure functions (no I/O,
  no Date.now inside logic) with version constants.
- **Security:** server-only modules for secret key/Fireworks key; ownership check
  before every admin write; never log document text or secrets; uploads validated
  by magic bytes; no `SECURITY DEFINER`; RLS on all public tables; least-privilege
  grants.
- **Honest copy:** "Match ranking score", "Priority", "AI-generated summary",
  "provisional hypothesis"; never "confidence", "probability", "verified".
- **Accessibility:** labels for every control, keyboard reachable, `aria-live`
  for run progress, text + icon beside colour (PRD §13.3, web-design-guidelines).
- **Error UX:** every failure maps to an actionable message (PRD §15 table).
- **Tests first where cheap:** pure modules (normalization, scoring, state
  machine) are TDD; UI verified by E2E.
- **Git:** conventional commits per milestone (`feat(auth): …`, `test(phase-3): …`)
  when the repo is initialised by the user.

---

## 11. User actions checklist (things I cannot do from the sandbox)

- [ ] Run dependency install (exact block in Phase 1 doc).
- [ ] Confirm `supabase/migrations/0001_init.sql` ran cleanly in the Supabase SQL editor.
- [ ] Supabase Auth → Email provider enabled, **Confirm email OFF**, Site URL `http://localhost:3000`.
- [ ] Run `pnpm dev` / gate commands when asked; paste outputs or let me read the files they write.
- [ ] Create the public GitHub repo and push (submission requirement).
- [ ] Deploy to Vercel and set the same env vars in the dashboard.
- [ ] Record the 2-minute demo video on HackerSquad (human speaker, no AI voiceover).
- [ ] Capture the private Nexus usage-proof screenshot (redacted: models used, usage/spend during build window, estimated savings, short note tying Nexus activity to the project).

---

## 12. Definition of Done (PRD §20) → evidence

| # | DoD item | Phase | Evidence |
|---|---|---|---|
| 1 | Eight-document synthetic case processed end to end | 2–4 | live run record + E2E + `eval-report.json` |
| 2 | Every accepted fact retains raw value + source evidence | 2 | provenance unit/integration tests + live DB spot-check |
| 3 | Tested calendar conversion + several name variants handled | 3 | `dates.test.ts`, `normalization.test.ts` + 28-pair matrix |
| 4 | Plausible lookalike surfaced as conflict, not linked | 3–4 | 28-pair matrix (D7 pairs → `conflicting_evidence`) + E2E reject |
| 5 | Ranking deterministic, transparent, not "confidence" | 3–4 | `scoring.test.ts` + UI copy audit |
| 6 | Graph + comparison panel show links and source evidence | 4 | E2E screenshots + component tests |
| 7 | Accept/reject/defer recorded in append-only audit | 4 | `review-state.test.ts`, integration audit test, E2E |
| 8 | One document can fail without aborting the case | 2 | `pipeline-run.test.ts` failure-isolation case |
| 9 | Pinned open-weight model via Nexus, no closed fallback | 2 | run metadata (`model_id`), adapter unit test rejecting `auto` |
| 10 | Sequential + concurrent benchmarks on same fixture | 5 | `bench-report.json` + run-history UI |
| 11 | App warns against uploading real client records | 1/4 | synthetic banner E2E assertion |
| 12 | Judge understands use case + limits from demo alone | 5–6 | demo script + video outline |

---

## 13. Out of scope (do not build)

Real client data, identity verification, biometrics/fraud, legal advice,
eligibility decisions, auto-merge/delete of records, full case management
(messaging, billing, CRM, forms), unbounded OCR/handwriting, broad language/
calendar coverage, production compliance/retention, automatic model routing,
vector DB, separate queue/microservices/agent framework (TDD §3), analytics
dashboards, team roles.

---

## 14. Plan maintenance

- Status lives in `plans/README.md` (single place).
- Any deviation from a phase doc is recorded in that phase's gate file under
  **Deviations** with reason and follow-up.
- Contract changes (schemas, scoring config, routes) update
  `02-architecture-and-contracts.md` first, then code.
- Answer key changes require a note in the gate file and a re-run of `pnpm eval`.
