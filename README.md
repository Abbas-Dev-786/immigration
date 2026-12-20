# IdentityGraph

**Evidence-first identity reconciliation workspace for immigration caseworkers** — a hackathon MVP built with Next.js 16, Supabase, and a pinned open-weight vision model on Fireworks Nexus.

> **Synthetic data demo — do not upload real client records.**
> IdentityGraph produces **provisional, evidence-linked candidate relationships** between identity mentions. It does not verify identity, make legal determinations, or merge records automatically. Every link is a hypothesis for a human reviewer.

---

## Current product direction — Client Document Desk

The product direction is now a B2B **client document collection and pre-submission QA workspace** for small immigration consultancies. The existing identity reconciliation and courtroom capabilities remain in the codebase as a secondary evidence engine, while the primary workflow becomes:

**Create a client case → share a checklist and secure upload link → client uploads documents → consultant prepares files → deterministic packet QA → consultant resolves findings → audit trail and export.**

### Implemented document-desk workflow (20 Dec 2026)

- Create a case with an optional client record and a consultant-verifiable starter checklist (`canada-study-permit-starter`).
- Case workspace checklist panel with progress, per-item received files, custom item creation, and consultant approve/reopen actions.
- Expiring client upload links: 32 random bytes, base64url token, SHA-256 hash stored in Postgres; creating a new link revokes prior active links.
- Public mobile-first upload page at `/upload/[token]` with no client account required.
- Public upload API `POST /api/upload/[token]/documents` with magic-byte type checks, size/count limits, SHA-256 duplicate detection, private original storage, checklist status updates, and audit events.
- New authenticated APIs:
  - `POST /api/cases/[caseId]/checklist`
  - `PATCH /api/cases/[caseId]/checklist/[itemId]`
  - `POST /api/cases/[caseId]/portal-link`
- **Deterministic file preparation:** `POST /api/cases/[caseId]/documents/prepare` creates immutable-source derived versions (`document_versions`) with safe ordered names, JPEG/PDF size compression, PDF page splitting, single-PDF packages for checklist items marked `single_package`, and a downloadable source → derived manifest. Original uploads are never overwritten.
- **Packet QA:** `POST /api/cases/[caseId]/qa` runs deterministic rules for missing required items, failed processing, name/DOB/identifier/relationship conflicts, expired documents, stale financial document dates, signature status, and obvious document-type mismatches. Findings are source-linked and resolved/dismissed/reopened by the consultant.
- **QA reporting:** `GET /api/cases/[caseId]/qa-report?format=md|json` exports the review-aid report; `pnpm eval:qa` scores deterministic QA against `fixtures/qa-answer-key.json` (current synthetic result: precision 1.0, recall 1.0, F1 1.0).
- **Client reminders:** `POST /api/cases/[caseId]/reminders` records a reminder and returns a `mailto:` or WhatsApp deep link for missing items. Nothing is sent automatically until a provider is configured.
- **Abuse and plan controls:** public uploads have an in-process sliding-window rate limit; new case creation enforces `MAX_ACTIVE_CASES`; case deletion recursively removes originals and derived files.
- Migrations `0005`–`0008` add the document desk, preparation versions, QA findings, reminder records, RLS policies, and extraction signals (`document_expiry`, `document_date`, `signature`).

### AI-guided intake and playbook engine (in progress)

The next product layer adds a secure, text-first client intake interview driven by versioned country/route playbooks.

- **Playbooks:** starter playbooks for Canada study permit (India starter), Canada visitor visa, and UK student visa. Each snapshots a version onto the case and derives its checklist template.
- **Secure intake links:** expiring high-entropy tokens, SHA-256 hash only in Postgres, old active links revoked when a new one is created.
- **Public interview:** `/intake/[token]` — mobile-first one-question-at-a-time interview with save-and-resume and no client account.
- **Grounded AI brief:** pinned Fireworks model summarizes only supplied answers and may cite only supplied question keys; invalid citations retry once and are rejected without losing answers.
- **Consultant panel:** playbook context, link generation, answer review, AI case brief, and follow-up questions.
- **Answer-to-document QA:** canonical intake facts (name, DOB, passport number, passport expiry) are compared deterministically against extracted document facts and become source-linked QA findings.

New routes:

```text
POST /api/cases/[caseId]/intake-link
POST /api/intake/[token]/answers
POST /api/intake/[token]/complete
GET  /intake/[token]
```

Migration `0009_ai_intake_playbooks.sql` must be applied before using intake features. After that, add and run the intake browser E2E.

### Explicit boundaries

- No eligibility decisions, approval probabilities, legal advice, fraud coaching, or automatic government submission.
- Starter templates are editable starting points that the consultant must verify against current official requirements and the client's intake.
- The public portal exposes only the case title, client display name, checklist metadata, and safe document summaries.
- Stripe/Razorpay billing and official WhatsApp Business Cloud delivery still require external provider credentials; current reminders are draft/deep links only. Distributed abuse monitoring can replace the in-process rate limiter before scale. See `docs/superpowers/plans/2026-12-20-client-document-desk.md`.

---

## What it does

Immigration case files often contain several records for the same person with inconsistent details: names transliterated or reordered differently, dates in different calendars or formats, missing fields, or genuinely different people with similar names. Document extraction alone does not answer _"are these the same person, why, and where is the proof?"_

IdentityGraph turns a small document packet into a reviewable identity evidence graph:

1. **Ingest** — TXT, text-based PDF, scanned/image-only PDF (pages rendered to images), and PNG/JPG. Files are validated by magic bytes, size, page and count limits, with SHA-256 duplicate detection; documents live in a private storage bucket.
2. **Extract** — each document is processed **concurrently** (bounded worker pool, default 4) through a **pinned open-weight model** (`accounts/fireworks/models/glm-5p3-flash`) via Fireworks Nexus using structured outputs (`response_format: json_schema`). Every fact carries `raw_value`, `source_page`, `source_quote` and a locator status (`verified` for text pages, `approximate` for image transcriptions — enforced server-side). One document failing never aborts the case.
3. **Normalize** — deterministic, versioned, non-destructive: Unicode/case/punctuation folding, a curated Persian/Dari ↔ Latin transliteration table, Jalali → Gregorian conversion with `jalaali-js` (round-trip verified; unsupported or ambiguous dates are never guessed), identifier/place/relationship rules. Raw values are never overwritten.
4. **Reconcile** — every cross-document mention pair is compared into attribute states (`agree`, `possible_equivalent`, `conflict`, `missing`, `not_comparable`) with the comparison method and evidence rows, then scored with a transparent **match ranking score** (weights: name 35 · DOB 30 · document ID 20 · place 10 · relationship 5; `ranking_v1`). The score is a priority for review — **not a probability**.
5. **Explain** — a grounded, clearly-labelled **AI-generated summary** that may cite only fact IDs supplied for that pair; unknown or out-of-group citations are rejected (with one corrective retry) and the deterministic comparison remains authoritative.
6. **Visualize** — an evidence graph (document nodes + person-mention nodes + candidate edges labelled and coloured by review status, dashed for conflicting evidence), a sortable candidate table, and a collapsible Evidence Tray showing raw values, normalized values, quotes, page numbers, comparison states and methods.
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

The demo focuses on `D1 ↔ D7`: the names look similar, but the deterministic comparison conflicts on date of birth, place, and passport number. Selecting the pair in the **Candidates** view (or clicking its edge in the **Graph**) opens the **Candidate Inspector** on the right and auto-opens the **Evidence Tray**. In the inspector's **Courtroom** section, clicking **Cross-examine** requests a clearly labelled Advocate/Prosecutor argument pair. When generation succeeds, the Prosecutor can call out the lookalike conflicts and cite only deterministic fact IDs, each rendered as a structured citation card. The human reviewer then rejects the provisional link in **Human decision**, and **Export → Proof pack → Markdown** in the **Export Center** downloads the complete source-to-audit chain. The AI informs the review; the human remains the decision-maker.

### New API routes and export format

- `POST /api/candidates/[candidateId]/cross-examine` — verifies ownership through the request-scoped RLS client, loads deterministic evidence, makes the two role-specific Fireworks calls, validates citations, and inserts one append-only cross-examination record. Model or validation failures return a useful `not_generated` or `rejected` record rather than silently replacing the deterministic comparison.
- `GET /api/cases/[caseId]/proof-pack?format=md|json` — owner-only export. `format=md` returns a human-readable Markdown audit artifact; `format=json` returns the machine-readable pack. Both are attachment downloads with `Cache-Control: no-store`.

---

## Case Cockpit (workspace UI)

The case workspace is a two-pane **Case Cockpit** built around one reviewer loop: understand the case → inspect evidence → cross-examine a candidate → record a human decision → export an audit artifact. It changes presentation only — every backend API, data contract, model setting and safety boundary is unchanged.

```text
┌──────────────────────────────────────────────────────────────┐
│ App header + persistent synthetic-data notice                 │
├──────────────────────────────────────────────────────────────┤
│ Case Cockpit header                                           │
│ Title · status · documents / candidates / conflicts · run    │
│ actions: Export (Export Center) · Delete case                 │
├──────────────────────────────────────────────────────────────┤
│ Guided workflow strip — Next: …                               │
├────────────────────────────────────┬─────────────────────────┤
│ Evidence Canvas                     │ Candidate Inspector     │
│  Graph │ Candidates │ Audit         │  Verdict                │
│  Analysis · Documents · Run history │  Evidence comparison    │
│  Evidence Tray (auto-opens)         │  Courtroom              │
│                                     │  Human decision         │
│                                     │  Review history         │
└────────────────────────────────────┴─────────────────────────┘
```

### Case Cockpit header

`CaseCockpitHeader` is the persistent case summary bar: case title, status badge, synthetic-case badge, created date, count chips (`documents`, `candidates`, `conflicts`) and the last-run status (`No analysis run yet` or `Last run: <status>`). Its actions hold the **Export Center** and **Delete case**; **Run analysis** stays in the Analysis panel next to the documents it processes.

### Guided workflow strip

`GuidedWorkflowStrip` is a six-step reviewer strip — **Upload documents → Run analysis → Review candidates → Cross-examine → Record decision → Export proof pack**. It names the next action in text (`Next: Run analysis`, `Next: Select a candidate`, …) and labels every step `Done`, `Next` or `Ready` with an icon, so meaning never depends on colour. It is informative, never blocking, wraps instead of scrolling horizontally, and is derived from the case state when the workspace loads (documents present, a completed or partial run, candidates present).

### Evidence Canvas

`EvidenceCanvas` is the left pane's primary review surface: one card with a segmented tab control for **Graph**, **Candidates** and **Audit** (Graph is the default view).

- **Graph** — React Flow evidence graph with review-status filter buttons and a live filtered count, a labelled legend, node-level disclosure buttons for full filenames and mention details, and edges that show a status word alongside the score. The selected pair is highlighted only while its link is visible; when a filter hides it, the graph says so.
- **Candidates** — a compact table of provisional links sorted by match ranking score. Rows expose `aria-pressed` and a visible `Selected` badge; below the `sm` breakpoint the table becomes stacked cards, and a mobile-visible **Sort score** control stays available with a polite sort-direction status.
- **Audit** — the read-only, chronological case timeline.

Below the canvas sit the **Analysis** panel (run mode, `Run analysis`, persistent analysis status and last-run summary), the **Documents** panel (upload, per-file status, signed-link open and guarded remove) and **Run history**. Each async region uses a persistent `aria-live="polite"` status, and long filenames, quotes and error text wrap rather than overflow.

### Candidate Inspector

`CandidateInspector` is the right pane. With no candidate selected it shows orientation guidance — *"Select a candidate link to inspect its evidence, run a cross-examination, and record a decision."* — rather than an empty wall. Selecting a candidate opens a case-file view with five collapsible `InspectorSection` sections:

1. **Verdict** — review status, evidence label, match ranking score (explicitly *"Priority for review — not a probability of identity"*), coverage, conflict count and the score breakdown.
2. **Evidence comparison** — the deterministic attribute-by-attribute comparison, plus the clearly labelled **AI-generated summary** and its cited-fact chips.
3. **Courtroom** — the **Courtroom Spotlight** (below).
4. **Human decision** — optional reviewer note and **Accept / Reject / Defer / Reopen**. The human reviewer is the only decision-maker.
5. **Review history** — chronological human decisions with actor, timestamp, transition and note.

Candidate-scoped state is remounted by candidate id, so switching candidates can never show a previous candidate's arguments, note or history.

### Evidence Tray

`EvidenceTray` is a collapsible panel in the left pane that gives the raw evidence behind the selected link without leaving the graph. It is hidden when nothing is selected, opens automatically on every selection, and can be collapsed by the reviewer while that candidate stays selected; selecting a different candidate always reopens it (collapse state is not remembered across candidates). For every attribute it shows **raw value**, **normalized value**, **source quote**, **page number**, **comparison state** and **comparison method**, carries a `Deterministic evidence` badge, and states: *"Deterministic evidence — read directly from extracted facts. Not AI-generated and not an identity determination."* It is presentation-only and never mutates candidate data.

### Courtroom Spotlight

`CrossExaminationPanel` is styled as a first-class spotlight inside the **Courtroom** section: gavel header, **Adversarial cross-examination** heading with an **AI-generated** badge, the line *"AI-generated adversarial review — not a decision."*, a full-width primary **Cross-examine** action, and structured citation cards for both roles. Each Advocate/Prosecutor citation shows the fact's attribute, raw value, source quote and page number.

Failure states are honest and visually distinct: **Validated citations** appears only for a `valid` result; **Argument rejected** (grounding-validation failure) and **No cross-examination generated** (model failure, or no admissible deterministic facts for a role) show the exact machine-readable reason and *"No AI argument displayed."* Pending, failed and non-valid states render neutral role shells without evidence badges or destructive accents. The validated result is announced through a persistent polite live region; alerts sit outside it. The footer repeats that the human reviewer remains the decision-maker.

### Export Center

`ExportCenter` groups every download behind one **Export** dropdown in the cockpit header:

| Group           | Items                        | Endpoint                                  |
| --------------- | ---------------------------- | ----------------------------------------- |
| **Proof pack**  | Proof pack — Markdown, JSON  | `/api/cases/[caseId]/proof-pack?format=…` |
| **Case record** | Case record — Markdown, JSON | `/api/cases/[caseId]/export?format=…`     |

Every item is a native download link (`download` attribute) — no client-side navigation — and the proof-pack group carries the reminder **"Audit artifact — not a legal filing"**. Exports stay secondary to **Run analysis** and expose no secrets or signed storage URLs.

### Responsive behavior

`WorkspaceShell` is one readable column on mobile and tablet and two panes from the laptop breakpoint:

| Viewport      | Layout                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------- |
| `< 1024px`    | Single column: Evidence Canvas, workspace panels, Evidence Tray, then Candidate Inspector    |
| `1024–1279px` | Two panes: canvas `minmax(0,1fr)` + narrowed inspector `minmax(20rem,22rem)`                 |
| `≥ 1280px`    | Two panes: canvas `minmax(0,1fr)` + fixed `400px` inspector                                  |

The Playwright courtroom flow asserts the computed grid-column count, real pane positions and zero page-level horizontal overflow at `390×844`, `768×1024`, `1024×768` and `1280×900`.

### Accessibility

- **Skip link and landmark** — a `Skip to main content` link is the first focusable element and targets the `#main-content` main landmark, which is programmatically focusable (`tabIndex={-1}`).
- **Visible focus** — a global `:focus-visible` outline built on the `--ring` token covers native and custom focusable controls.
- **Reduced motion** — `prefers-reduced-motion: reduce` collapses animations and transitions and disables smooth scrolling.
- **Named regions and heading hierarchy** — the panes are named regions (`Evidence canvas`, `Candidate inspector`), the case title is the `h1`, and inspector sections are headings with native button accordion triggers.
- **No colour-only status** — graph edges include a status word, workflow steps carry `Done` / `Next` / `Ready`, and review, comparison and run statuses are text-bearing badges.
- **Persistent live regions** — analysis status, upload status, cross-examination result, sort direction and filtered graph counts are announced politely; error alerts use `role="alert"` outside those regions.
- **Keyboard reachability** — candidate rows, sort controls, accordion triggers, Export Center menu items and graph disclosure buttons are native buttons or links; disclosure buttons carry node-specific accessible names.
- **Long content** — filenames, quotes, AI summaries, review notes, actor metadata and section descriptions wrap (`overflow-wrap: anywhere` / `break-all`) instead of widening the layout.
- **Contrast** — status hints and error treatments were adjusted to meet WCAG 2.2 AA (≥ 4.5:1 for normal text) in light and dark themes.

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
- **Data:** Supabase Postgres (18 tables, RLS, explicit grants), Supabase Auth (email + password), Supabase Storage (private bucket, 60 s signed URLs)
- **Ingestion:** `pdfjs-dist` 6 (text + page rendering), `@napi-rs/canvas`, `sharp`
- **Dates:** `jalaali-js` 2.0.1 (pinned, round-trip verified)
- **Inference:** Fireworks Nexus — OpenAI-compatible `POST /inference/v1/chat/completions`, pinned `accounts/fireworks/models/glm-5p3-flash`, `response_format: json_schema`, `temperature: 0`; used for extraction, explanations, and the two-call adversarial cross-examination
- **Testing:** Vitest (unit + integration), React Testing Library + jsdom (component tests), Playwright (E2E)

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
5. `supabase/migrations/0005_client_document_desk.sql` — clients, per-case checklist snapshots, expiring upload links, document checklist assignment, RLS, and same-owner client guard
6. `supabase/migrations/0006_document_preparation.sql` — `document_versions`, `single_package` checklist flag, RLS
7. `supabase/migrations/0007_packet_qa.sql` — extraction enum additions, `qa_findings`, RLS
8. `supabase/migrations/0008_reminders.sql` — prepared reminder records, RLS
9. `supabase/migrations/0009_ai_intake_playbooks.sql` — playbook snapshot columns, expiring intake sessions, answers, RLS

Auth settings: **Email** provider enabled, **Confirm email off** (frictionless demo sign-up), Site URL `http://localhost:3000` locally; set the Vercel production URL as the Site URL after deployment. On the Supabase Free plan, leaked-password protection is plan-gated and recorded as an accepted risk for this synthetic-data MVP.

### 3. Run

```bash
pnpm dev          # http://localhost:3000
```

Sign up → **New case** (add a client and keep the starter checklist) → open the case → **Create client upload link** → open the link on your phone or another browser and upload files → **Approve** a received checklist item. The original demo path remains: **Load synthetic demo case** → **Run analysis** (Concurrent) → explore **Graph**, **Candidates** and **Audit** in the Evidence Canvas → select `D1 ↔ D7` to open the **Candidate Inspector** and the **Evidence Tray** → **Cross-examine** in the Courtroom section → **Accept / Reject / Defer** in Human decision → **Export → Proof pack → Markdown** in the Export Center.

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
| `pnpm test`                                | Vitest: unit + integration, including React Testing Library component tests in jsdom |
| `pnpm test:unit` / `pnpm test:integration` | Test subsets                                                                                     |
| `pnpm e2e`                                 | Playwright E2E — 5 Chromium specs: auth, AI-guided intake → AI brief → answer-to-document QA, document-desk checklist → upload → preparation → QA → reminder → exports, demo-case review/audit persistence, and courtroom cross-examination → proof-pack download with responsive checks (runs real Supabase + Fireworks) |
| `pnpm eval`                                | Runs the real pipeline in-process on the 8 fixtures and writes `plans/evidence/eval-report.json` |
| `pnpm eval:qa`                             | Evaluates deterministic packet QA against `fixtures/qa-answer-key.json` and writes `plans/evidence/qa-eval-report.json` |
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
- **UI scope.** The Case Cockpit redesign changed presentation only. The Guided workflow strip reflects case state at page load; the Candidate Inspector, Evidence Tray and Courtroom update live for the selected candidate.
- **Narrow scope by design.** One non-Gregorian calendar (Jalali) with a curated transliteration table for fixture vocabulary; text-first ingestion with vision for scanned pages; bounded documents (12) and pages (3). Broad language, script, calendar and OCR/handwriting coverage is out of scope for the MVP.
- **Not legal advice.** No eligibility, credibility, fraud or case-outcome determinations.

---

## Repository map

```
app/                 Next.js routes: (auth) login/signup, (app) cases + workspace, public /upload/[token], /api route handlers
components/          UI: app shell, auth forms, cases list/dialogs, checklist panel, preparation panel, QA panel, public upload portal, workspace Case Cockpit (cockpit header, guided workflow, Export Center, workspace shell, Evidence Canvas, graph, candidate table, Evidence Tray, Candidate Inspector, Courtroom Spotlight, documents, analysis controls, review, audit, runs)
lib/
  ingestion/         hybrid TXT / text-PDF / scanned-PDF / image preparation
  inference/         Fireworks adapter, prompts, Zod schemas, extraction + grounded explanation + adversarial cross-examination
  normalization/     deterministic text, transliteration, Jalali dates, names, identifiers, places, relationships
  reconciliation/    comparison engine, ranking_v1, candidate generation, persistence, grounding, breakdown reader, cross-examination grounding
  pipeline/          bounded concurrency, run orchestration, persistence, SSE events, explanation stage
  playbooks/         versioned country/route starter playbooks and intake questions
  intake/            answer validation, canonical mapping, grounded summary validation
  checklists/        starter templates, progress summary, checklist state transitions
  portal/            upload-link tokens and testable public-upload orchestration
  preparation/       deterministic names, image/PDF compression, PDF split/merge, manifests, preparation service
  qa/                deterministic packet QA rules, persistence service, state, reports, evaluation
  reminders/         missing-item email/WhatsApp draft builder
  data/              Supabase data access (cases, clients, checklists, upload links, document versions, QA findings, reminders, documents, runs, mentions, candidates, cross-examinations, audit, storage)
  proof-pack.ts      pure source → fact → comparison → AI review → human decision → audit pack builder
  supabase/          typed Database, browser/SSR/proxy/admin clients
  review.ts          review state machine + append-only audit events
proxy.ts             Next 16 session refresh + route guards
supabase/migrations/ 0001_init.sql–0009_ai_intake_playbooks.sql
fixtures/            8 synthetic documents (source + generated files), answer-key.json
scripts/             eval.ts, bench.ts, smoke-extract.ts, check-rls.ts, generate-fixtures.mjs
tests/               unit/, integration/, e2e/, fixtures/
docs/                product overview, PRD, technical design, two-pane workspace redesign spec (docs/superpowers/specs/)
plans/               master implementation plan, contracts, phase plans, evidence reports, demo script, submission checklist (UI redesign plan in docs/superpowers/plans/)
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
