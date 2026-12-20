# IdentityGraph

### Evidence-first immigration case preparation & review workspace

> **From messy client files to a citation-checked review packet — with the consultant in control.**

IdentityGraph is a B2B workflow, document-preparation, and verification platform for small immigration consultancies. It turns fragmented client intake answers and document packets into a traceable evidence workspace: clients submit information through secure links, AI sorts and extracts facts, deterministic rules catch inconsistencies, every AI answer is citation-validated, and the consultant reviews, challenges, and exports the packet.

**Synthetic data demo — do not upload real client records.**
This hackathon MVP intentionally enforces synthetic-only cases. IdentityGraph is not legal advice, not an eligibility decision, not an approval prediction, and never submits anything to a government authority.

[![Next.js](https://img.shields.io/badge/Next.js-16.4.6-black)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.3.1-149ECA)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Storage%20%2B%20Auth-3ECF8E)](https://supabase.com/)
[![Fireworks](https://img.shields.io/badge/Fireworks-Nexus%20%C2%B7%20pinned%20open--weight-FF6B35)](https://fireworks.ai/)
[![Tests](https://img.shields.io/badge/Vitest-498%20passing-6E9F18)](https://vitest.dev/)
[![E2E](https://img.shields.io/badge/Playwright-6%20passing-2EAD33)](https://playwright.dev/)
[![Live demo](https://img.shields.io/badge/Live%20demo-identitygraph--iota.vercel.app-000000?logo=vercel)](https://identitygraph-iota.vercel.app)

---

## Product gallery

<table>
<tr>
<td width="50%">
<img src="docs/assets/evidence-matrix.png" alt="Case Evidence Matrix comparing client intake answers with extracted passport facts and opening the Evidence Lens">
<p align="center"><sub><b>Evidence Matrix + Evidence Lens</b> — cross-source comparison with page-linked source excerpts</sub></p>
</td>
<td width="50%">
<img src="docs/assets/ai-trust-telemetry.png" alt="AI Trust and Telemetry panel showing pinned model, tokens, retries, QA resolution, and a citation-rejected Red Team fallback">
<p align="center"><sub><b>AI Trust &amp; Telemetry</b> — pinned model, usage, retries, guardrails, and honest rejection fallback</sub></p>
</td>
</tr>
<tr>
<td width="50%">
<img src="docs/assets/mobile-intake.png" alt="Mobile AI-generated intake brief with key facts and follow-up questions">
<p align="center"><sub><b>Mobile AI intake brief</b> — one-question-at-a-time client intake summarized with citations</sub></p>
</td>
<td width="50%">
<img src="docs/assets/mobile-evidence-lens.png" alt="Mobile Evidence Matrix and Evidence Lens showing a conflict between the client answer and passport document">
<p align="center"><sub><b>Mobile Evidence Lens</b> — source-backed conflict review without horizontal page overflow</sub></p>
</td>
</tr>
</table>

> Screenshots are generated from the real Playwright E2E flow against the live app, then cropped for this README. The E2E run also asserts zero page-level horizontal overflow at mobile and desktop widths.

---

## Table of contents

- [The problem](#the-problem)
- [The solution](#the-solution)
- [Why this stands out](#why-this-stands-out)
- [At a glance](#at-a-glance)
- [Core demo story](#core-demo-story)
- [3-minute demo script](#3-minute-demo-script)
- [Synthetic demo scenario](#synthetic-demo-scenario)
- [Feature tour](#feature-tour)
- [User flows](#user-flows)
- [Architecture](#architecture)
- [AI design & guardrails](#ai-design--guardrails)
- [Data model](#data-model)
- [API reference](#api-reference)
- [Security, privacy & limitations](#security-privacy--limitations)
- [Testing, evaluation & verification](#testing-evaluation--verification)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Repository map](#repository-map)
- [Roadmap](#roadmap)
- [Hackathon details](#hackathon-details)

---

## The problem

Small immigration consultancies run high-stakes document workflows on WhatsApp groups, email attachments, and shared drives. The work is repetitive but unforgiving:

- Clients answer questions vaguely, omit required documents, or submit mixed files with unhelpful names.
- Dates, names, passport numbers, and other facts conflict across intake answers and supporting documents.
- Consultants must manually compare every source, check checklist completeness, catch expired or stale documents, and chase missing items.
- AI can speed up reading, but an unsupported answer or hallucinated citation creates real risk.
- Files may be accidentally reused across cases or attached to the wrong client packet.
- Final review packets are assembled by hand, making provenance and auditability hard to prove.

Existing generic chat tools produce prose. Existing document portals collect files. Neither closes the loop from **messy input → structured evidence → verified review → exportable packet**.

## The solution

IdentityGraph is an **evidence-first review cockpit** built for the consultant workflow:

1. **Collect** — share expiring, token-hashed intake and upload links; clients need no account.
2. **Sort** — Smart Sorter reads mixed uploads and suggests the right checklist slot before anything is stored.
3. **Extract** — a pinned open-weight vision model extracts identity facts with page and quote provenance.
4. **Compare** — deterministic normalization and reconciliation compare intake answers and document facts.
5. **Review** — Evidence Matrix, Evidence Lens, QA findings, and Evidence Tray show exactly what each source says.
6. **Ask & challenge** — grounded case Q&A, adaptive follow-ups, and a two-role Red Team operate only over supplied evidence.
7. **Verify** — every AI citation is validated against allowed source IDs; unsupported output is corrected or rejected.
8. **Export** — one-click Review Packet ZIP plus full proof packs and audit trails with model, prompt, schema, and usage metadata.

The consultant remains the decision-maker at every step. AI is a retrieval, preparation, and challenge layer — never the authority.

## Why this stands out

| Judge-facing capability | Why it matters |
| --- | --- |
| **Smart Document Sorter** | Solves the first real pain point: mixed, badly named client uploads. The client sees a suggested checklist slot, can override it, and only confirms after review. |
| **Evidence Matrix + Evidence Lens** | Turns “these documents disagree” into a structured cross-source table with status, page number, quote, and comparison method. |
| **Ask the Case** | Answers live consultant questions from intake answers, extracted facts, checklist state, and QA findings — with validated citations or an explicit insufficient-evidence state. |
| **Review Packet ZIP** | Produces a real handoff bundle: documents, intake brief, QA report, preparation manifest, audit trail, optional Red Team report, SHA-256 inventory, and download warnings. |
| **AI Trust & Telemetry** | Shows pinned model alignment, duration, token usage, retry overhead, QA resolution, intake brief status, and append-only AI artifacts — not an opaque “AI score”. |
| **Cross-case reuse alerts** | Detects identical SHA-256 fingerprints across the same workspace and flags them for review — framed as accidental reuse or misfiling, never as fraud detection. |
| **Adaptive follow-up interview** | Converts vague client answers into a short set of neutral factual follow-ups, stored separately for consultant review. |
| **Pre-submission Red Team** | Advocate and Challenger roles inspect checklist state and QA findings with role-scoped citations, corrective retries, immutable snapshots, and explicit non-legal framing. |
| **Deterministic evidence engine** | Names, Jalali dates, transliterations, identifiers, places, and relationships are normalized and compared deterministically; the match ranking score is priority only, not probability. |
| **Safety by construction** | Strict JSON schemas, pinned model, citation allow-lists, human review, RLS on every table, token-hash-only public links, append-only audit artifacts, and synthetic-only database constraints. |

## At a glance

| Area | Details |
| --- | --- |
| **Primary users** | Solo immigration consultants, small agencies, and their clients |
| **Starter routes** | Canada study permit (India starter), Canada visitor visa, UK student visa |
| **Application** | Next.js 16.4.6 App Router, React 19.3.1, TypeScript strict, Tailwind CSS 4, shadcn/base-ui, React Flow 13 |
| **Data & auth** | Supabase Postgres (21 tables, RLS, explicit grants), Supabase Auth, private Storage bucket with signed URLs |
| **Inference** | Fireworks Nexus, pinned `accounts/fireworks/models/glm-5p3-flash`, `temperature: 0`, `response_format: json_schema` |
| **Documents** | TXT, text PDF, scanned/image PDF, PNG, JPEG; magic-byte validation, SHA-256 dedupe, PDF/image preparation, PDF split/merge, ZIP packaging |
| **AI surfaces** | Extraction, explanations, adversarial cross-examination, intake summary, Smart Sorter, Ask the Case, adaptive follow-ups, Red Team |
| **Verification** | 498 Vitest tests in 101 files, 6 Playwright E2E specs, strict typecheck, ESLint, production build |
| **Hard boundary** | No eligibility decisions, approval predictions, legal advice, fraud determinations, misrepresentation coaching, or automatic government submission |

---

## Core demo story

> **Messy files → Smart Sorter fills the checklist → Evidence Matrix reveals a conflict → Evidence Lens shows the source → consultant resolves it → Ask the Case answers with citations → Red Team challenges the packet → one-click Review Packet ZIP.**

```mermaid
flowchart LR
    A["Messy client files"] --> B["Smart Sorter"]
    B --> C["Checklist filled<br/>client confirms or overrides"]
    C --> D["Evidence Matrix"]
    D --> E["Evidence Lens<br/>page + quote + method"]
    E --> F["Consultant resolves<br/>QA findings"]
    F --> G["Ask the Case<br/>cited answer or insufficient evidence"]
    G --> H["Red Team<br/>Advocate + Challenger"]
    H --> I["Review Packet ZIP<br/>documents + reports + manifest + audit"]

    classDef input fill:#fff4e6,stroke:#c2410c,color:#431407;
    classDef ai fill:#eef2ff,stroke:#4f46e5,color:#1e1b4b;
    classDef human fill:#ecfdf5,stroke:#059669,color:#064e3b;
    classDef export fill:#fef2f2,stroke:#dc2626,color:#7f1d1d;
    class A,B input;
    class D,E,G,H ai;
    class C,F human;
    class I export;
```

## 3-minute demo script

| Time | Action | What judges see |
| --- | --- | --- |
| **0:00–0:25** | Open the case workspace | Header with case status, guided workflow, document/candidate counts, one-click **Review packet ZIP**, Export Center, and persistent synthetic-data banner. |
| **0:25–0:55** | Show **Client intake** and **Adaptive follow-up interview** | A completed 13-question client intake, citation-checked AI brief, and up to three neutral factual follow-ups generated only from supplied answers. |
| **0:55–1:25** | Open **Evidence Matrix**, then click the passport **Full name** cell | Intake says `Asha Verma`; passport extraction says `RAHIMI MARYAM`. The **Evidence Lens** shows both values, the page-1 source quote, method, and `Conflict` status. |
| **1:25–1:55** | Ask the Case: “Which required checklist items are still missing?” | Grounded answer citing checklist sources; then ask an unsupported question to show **Insufficient evidence** instead of a guess. |
| **1:55–2:25** | Run **Pre-submission Red Team** | Advocate cites approved/received checklist items and closed QA findings; Challenger cites missing/needs-review items and open QA findings. If the model cites an unsupported source, the UI shows **Citations rejected** — never uncited AI arguments. |
| **2:25–2:50** | Click **Review packet ZIP** | Downloads `identitygraph-review-packet-*.zip` containing the original/prepared document copies, intake brief, QA report, preparation manifest, audit trail, optional Red Team report, and `manifest.json` with SHA-256 hashes and warnings. |
| **2:50–3:00** | Open **AI trust & telemetry** and **Document reuse alerts** | Pinned model alignment, tokens, retries, QA resolution, intake status, run history, guardrails, and same-owner cross-case fingerprint reuse alerts. |

### Optional 8-minute deep dive

1. Open the synthetic demo case and run the identity reconciliation pipeline.
2. Explore Graph / Candidates / Audit and select `D1 ↔ D7` (the lookalike passport).
3. Run the **Courtroom** Advocate/Prosecutor cross-examination and inspect role-scoped fact citations.
4. Record a human **Reject** decision with a note.
5. Export **Proof pack → Markdown** and show the complete source → fact → comparison → AI review → human decision → audit chain.
6. Show **AI Trust & Telemetry** and explain why the model is pinned, grounded, and never authoritative.

## Synthetic demo scenario

Eight fictional records in `fixtures/synthetic-case/files/` intentionally include inconsistent names, calendars, aliases, a lookalike person, and a contradictory relationship claim:

| ID | File | Format | Deliberate complication |
| --- | --- | --- | --- |
| D1 | `D1-passport-extract.pdf` | text PDF | Primary Latin-script name, Gregorian DOB, passport number |
| D2 | `D2-birth-certificate.pdf` | scanned image-only PDF | Persian/Dari script name, **Jalali** DOB `۱ فروردین ۱۳۶۹` = 1990-03-21 |
| D3 | `D3-previous-application.pdf` | text PDF | Reordered name fields, older transliteration alias (`Mariam Rahimi`) |
| D4 | `D4-travel-record.txt` | TXT | Abbreviated name (`M RAHIMI`), partial DOB (`1990`) |
| D5 | `D5-family-attestation.pdf` | text PDF | Relationship evidence (father Ahmad Rahimi), variant spelling `Rahimee` |
| D6 | `D6-government-record.pdf` | text PDF | DOB `[not recorded]`; national ID (Tazkira), not passport |
| D7 | `D7-second-passport.png` | PNG | **Lookalike person**: DOB 1991-03-21, Herat, passport P7654321 |
| D8 | `D8-supporting-statement.txt` | TXT | **Contradictory claim**: calls Ahmad Rahimi her brother while D5 says father |

`fixtures/answer-key.json` is the human-authored evaluation ground truth. It is used only by tests and evaluation scripts — never by runtime application code and never sent to a model.

---

## Feature tour

### 1. Client Document Desk

**What it does**

- Creates a case with an optional client record and a consultant-editable starter checklist.
- Creates expiring, high-entropy public upload links. Only a SHA-256 token hash is stored; creating a new link revokes the prior active link.
- Gives clients a mobile-first upload portal at `/upload/[token]` with no client account.
- Validates files by magic bytes, size, page count, document count, and SHA-256 duplicate detection.
- Stores originals in a private Supabase Storage bucket; public access is never granted directly.
- Tracks checklist state (`missing → received → needs_review → approved`), consultant notes, and approve/reopen actions.
- Prepares deterministic derived versions with safe filenames, size-bounded PDFs/images, page splits, and single-PDF packages for checklist items marked `single_package`.
- Produces downloadable preparation manifests and prepares email/WhatsApp reminder drafts for missing items. Nothing is sent automatically.

**Key files:** `components/portal/client-upload-portal.tsx`, `lib/portal/`, `lib/preparation/`, `lib/checklists/`, `lib/data/upload-links.ts`, `app/api/upload/[token]/documents/route.ts`

### 2. AI-Guided Intake & Versioned Playbooks

**What it does**

- Snapshots a playbook key/version onto a case and derives a starter checklist template.
- Provides starter playbooks for:
  - Canada study permit — India starter
  - Canada visitor visa — starter
  - UK student visa — starter
- Runs a one-question-at-a-time mobile interview at `/intake/[token]` with save-and-resume.
- Validates answers by question type and required status.
- Generates an AI case brief using only supplied answers and validates every `question_key` citation.
- Preserves all answers even when the model fails or its citations are rejected.
- Maps canonical intake facts (full name, DOB, passport number, passport expiry) into deterministic answer-to-document QA.

**Key files:** `lib/playbooks/catalog.ts`, `lib/intake/`, `lib/inference/intake-summary.ts`, `components/intake/intake-panel.tsx`, `components/intake/client-intake-interview.tsx`, `app/intake/[token]/page.tsx`

### 3. Smart Document Sorter

**What it does**

- Accepts a mixed set of client uploads in one flow.
- Classifies each file against the case checklist using the pinned vision model, including scanned image pages sent as proper `image_url` content parts.
- Returns a suggested checklist item, confidence, document type, and short factual reason.
- Lets the client override the suggested slot before confirming.
- Nothing is stored until the user confirms the assignments; confirmed files use the existing secure upload endpoint.

**Why it matters:** it removes the most common early bottleneck — “which checklist item is this file?” — without letting AI silently misfile a document.

**Key files:** `lib/inference/smart-sort.ts`, `lib/smart-sort/validation.ts`, `app/api/upload/[token]/classify/route.ts`, `components/portal/client-upload-portal.tsx`

### 4. Case Evidence Matrix + Evidence Lens

**What it does**

- Builds a cross-source table comparing canonical client intake answers with extracted document facts.
- Supported canonical attributes:
  - Full name
  - Date of birth
  - Passport number
  - Passport expiry
- Uses deterministic comparators (`compareNames`, `compareDates`, `compareIdentifiers`) and shows per-cell and aggregate states: **Agree**, **Possible match**, **Conflict**, **No document yet**, **Not comparable**.
- Selecting any document cell opens the **Evidence Lens**: client value, document value, source quote, page number, comparison method, and status.
- Handles multiple documents in the same row and ignores non-passport document identifiers for the passport row.

**Key files:** `lib/evidence/matrix.ts`, `components/evidence/evidence-matrix-panel.tsx`

### 5. Deterministic Packet QA & Preparation

**What it does**

- Runs deterministic QA rules over documents, extracted facts, checklist state, and intake facts:
  - Missing required checklist items
  - Failed document processing
  - Name, DOB, identifier, and relationship conflicts
  - Expired documents
  - Stale financial documents (configurable threshold)
  - Missing signature indicators
  - Obvious document-type mismatches
- Persists findings with rule ID/version, severity, fingerprint, source links, evidence JSON, and consultant resolution state.
- Supports **Resolve / Dismiss / Reopen** actions with notes and audit events.
- Exports Markdown/JSON QA reports.
- Preparation is deterministic and reproducible: derived versions are separate from immutable originals.

**Key files:** `lib/qa/rules.ts`, `lib/qa/service.ts`, `lib/qa/report.ts`, `components/qa/qa-panel.tsx`, `lib/preparation/service.ts`

### 6. Adaptive Follow-Up Interview

**What it does**

- Reviews the latest answered intake session and generates up to **three** neutral, factual follow-ups for vague or incomplete answers.
- Each follow-up includes a question, reason, and 1–2 cited answer keys.
- Rejects unknown keys, duplicate keys, repeated original questions, duplicate follow-ups, or citation-set mismatches.
- Stores each round separately in `intake_follow_up_rounds` with model, prompt, schema, duration, attempts, and usage metadata.
- Lets the consultant copy questions to share through their normal channel; questions are never sent automatically.

**Key files:** `lib/inference/intake-follow-ups.ts`, `lib/follow-ups/validation.ts`, `app/api/cases/[caseId]/intake/follow-ups/route.ts`, `components/intake/adaptive-follow-up-panel.tsx`

### 7. Ask the Case

**What it does**

- Answers a consultant question using only the case's:
  - Intake answers
  - Extracted document facts
  - Document metadata
  - Checklist state
  - QA findings
- Returns either:
  - `answered` with 1–8 validated citation snapshots, or
  - `insufficient_evidence` with a plain explanation of what is missing.
- Rejects unknown, duplicate, empty, or excessive citations; performs a corrective retry before rejecting.
- Persists every question/answer in `case_questions` with model, prompt, schema, usage, duration, and attempt metadata.
- Displays source labels and excerpts in the UI and collapses long source lists after the first four.

**Key files:** `lib/ask/context.ts`, `lib/ask/validation.ts`, `lib/inference/ask-case.ts`, `app/api/cases/[caseId]/ask/route.ts`, `components/ask/ask-case-panel.tsx`

### 8. Pre-Submission Red Team

**What it does**

- Runs two role-scoped reviewers over packet completeness evidence:
  - **Advocate** — allowed to cite approved/received checklist items and resolved/dismissed QA findings.
  - **Challenger** — allowed to cite missing/needs-review checklist items and open QA findings.
- If one side has no matching sources, it receives a deterministic “no matching sources” summary instead of an ungrounded model argument.
- Validates each argument strictly: schema, summary length, allowed citation IDs, no duplicates, and required citations when sources exist.
- Performs up to **two corrective retries** for citation failures before rejecting the snapshot.
- Persists immutable rows in `red_team_reviews`; no update or delete policy exists for authenticated clients.
- Never decides eligibility, predicts approval/refusal, or provides legal advice.

**Key files:** `lib/red-team/context.ts`, `lib/red-team/validation.ts`, `lib/inference/red-team.ts`, `app/api/cases/[caseId]/red-team/route.ts`, `components/reviews/red-team-panel.tsx`

### 9. Review Packet ZIP

**What it does**

- One-click download from the case header and the Export menu.
- Uses prepared document versions when available; falls back to immutable originals for documents without prepared copies.
- Sanitizes filenames, de-duplicates collisions, and never allows path traversal.
- Includes a manifest with source kind, document/version IDs, size, and SHA-256 for every included file.
- If a storage download fails, the packet remains downloadable and records a warning in `manifest.json` and `README.md`.

**Packet structure**

```text
identitygraph-review-packet-<case>.zip
└── review-packet/
    ├── README.md
    ├── manifest.json
    ├── reports/
    │   ├── intake-brief.md
    │   ├── qa-report.md
    │   ├── preparation-manifest.md
    │   ├── preparation-manifest.json
    │   ├── audit-trail.md
    │   └── red-team.md            # when a Red Team snapshot exists
    └── documents/
        ├── prepared/
        │   ├── normalized/
        │   ├── page/
        │   └── package/
        └── originals/             # fallback for unprepared documents
```

**Key files:** `lib/review-packet/plan.ts`, `lib/review-packet/reports.ts`, `lib/review-packet/build.ts`, `app/api/cases/[caseId]/review-packet/route.ts`, `components/workspace/review-packet-button.tsx`

### 10. AI Trust & Telemetry

**What it does**

- Aggregates operational evidence from stored runs, case events, QA findings, intake sessions, and AI artifacts:
  - Configured pinned model and observed model IDs
  - Latest run status, duration, mode, and concurrency
  - Prompt/completion/total token usage
  - Document attempts and retry count
  - QA resolution progress
  - Intake brief status and cited key count
  - Case questions, follow-up rounds, and Red Team snapshot counts
- Shows guardrails:
  - Pinned model
  - Structured outputs
  - Citation validation
  - Human decision layer
  - Append-only AI audit
- Flags model mismatches for review instead of silently treating them as aligned.
- Displays an expandable run history table.

**Key files:** `lib/telemetry/build.ts`, `components/trust/ai-trust-panel.tsx`

### 11. Cross-Case Document Reuse Alerts

**What it does**

- Computes SHA-256 fingerprints already stored on documents.
- Looks for the same fingerprint in the current case and another case owned by the same workspace.
- Shows the current-case file, other case links, upload times, and case count.
- Frames the result as a review alert: *“Confirm whether this is intentional document reuse or a file assigned to the wrong case.”*
- Never calls it fraud, never blocks the upload, and never exposes cases outside the owner's RLS scope.

**Key files:** `lib/document-reuse/detect.ts`, `lib/data/document-reuse.ts`, `components/evidence/document-reuse-panel.tsx`

### 12. Identity Reconciliation & Adversarial Courtroom (deep evidence engine)

The original evidence engine remains available for the synthetic demo case and deeper identity review:

- **Ingestion:** hybrid TXT/text-PDF/scanned-PDF/image preparation with `pdfjs-dist`, `@napi-rs/canvas`, and `sharp`.
- **Extraction:** pinned vision model with structured JSON output; every fact stores `raw_value`, `source_page`, `source_quote`, locator status, ambiguity status, calendar system, identifier type, and relationship fields.
- **Normalization:** Unicode/case/punctuation folding, curated Persian/Dari ↔ Latin transliteration, Jalali ↔ Gregorian conversion, identifiers, places, relationships. Raw values are never overwritten.
- **Reconciliation:** deterministic comparison states (`agree`, `possible_equivalent`, `conflict`, `missing`, `not_comparable`), transparent `ranking_v1` match ranking score (priority only, not probability), and candidate generation.
- **Adversarial cross-examination:** Advocate and Prosecutor call the pinned model in parallel with role-scoped allowed fact IDs; invalid citations are rejected; results are immutable append-only rows.
- **Human decision:** Accept / Reject / Defer / Reopen with reviewer notes and append-only `review_events`.
- **Evidence UI:** React Flow graph, candidates table, Evidence Tray, Candidate Inspector, courtroom citation cards, audit timeline, run history.
- **Exports:** proof pack Markdown/JSON with source → fact → comparison → AI argument → human decision → audit trail.

**Key files:** `lib/ingestion/`, `lib/normalization/`, `lib/reconciliation/`, `lib/pipeline/`, `lib/proof-pack.ts`, `components/workspace/`

### 13. Audit Trail & Proof Packs

- Every sensitive action appends to `case_events`; human review decisions append to `review_events`.
- AI artifacts store model, prompt version, schema version, duration, attempts, and usage metadata.
- Proof packs and case exports are owner-only downloads with `Cache-Control: no-store`.
- Append-only tables have no authenticated `UPDATE`/`DELETE` policies.
- Exports explicitly state that they are audit artifacts, not legal filings.

---

## User flows

### Consultant journey

```mermaid
flowchart TD
    A["Sign up / sign in"] --> B["Create case<br/>choose playbook + client"]
    B --> C["Share expiring intake link"]
    B --> D["Share expiring upload link"]
    C --> E["Client completes interview<br/>no account required"]
    D --> F["Client uploads mixed files"]
    F --> G["Smart Sorter suggests slots"]
    G --> H["Client confirms / overrides"]
    H --> I["Private document storage"]
    E --> J["Grounded AI intake brief"]
    I --> K["Run analysis"]
    K --> L["Deterministic extraction<br/>+ normalization + reconciliation"]
    J --> M["Evidence Matrix + Lens"]
    L --> M
    L --> N["Packet QA findings"]
    N --> O["Consultant resolves / dismisses"]
    O --> P["Ask the Case + Adaptive follow-ups"]
    M --> P
    P --> Q["Pre-submission Red Team"]
    Q --> R["Review Packet ZIP / Proof Pack"]
    O --> R
```

### Client journey (no account)

```mermaid
flowchart LR
    A["Open secure link"] --> B["Review case + playbook context"]
    B --> C["Start one-question-at-a-time interview"]
    C --> D["Save answer"]
    D --> E{"More questions?"}
    E -- Yes --> C
    E -- No --> F["Submit interview"]
    F --> G["Answers saved + AI brief generated"]
    B --> H["Open upload portal"]
    H --> I["Select mixed files"]
    I --> J["Smart Sorter suggestion"]
    J --> K["Confirm or override checklist slot"]
    K --> L["Upload confirmed files"]
    L --> M["Private storage + checklist received"]
```

### AI processing & validation sequence

```mermaid
sequenceDiagram
    autonumber
    participant C as Consultant
    participant UI as Next.js Route Handler
    participant DB as Supabase Postgres/Storage
    participant P as Processing Pipeline
    participant F as Fireworks Nexus
    C->>UI: Run analysis
    UI->>DB: Verify owner via RLS + load documents
    UI->>P: Start bounded processing run
    par Concurrent documents
        P->>DB: Download original from private storage
        P->>F: Send text/vision pages with JSON schema
        F-->>P: Untrusted JSON response
        P->>P: Zod validation + page/quote provenance checks
        P->>DB: Persist facts, run metadata, audit events
    end
    P->>P: Normalize + reconcile + rank candidates
    P->>F: Grounded candidate explanations
    P->>P: Validate citations + retry once if needed
    P->>DB: Persist QA findings + final run telemetry
    UI-->>C: SSE progress + completed/partial/failed status
```

### Failure & recovery flows

| Situation | System behavior |
| --- | --- |
| Expired/revoked upload or intake link | Public endpoint returns `NOT_FOUND` without disclosing case existence |
| Unsupported file magic bytes | Rejected per file with `UNSUPPORTED_FILE_TYPE`; valid files in the batch still proceed |
| Duplicate file in the same case | Rejected with `DUPLICATE_DOCUMENT` and `existingDocumentId` |
| Model timeout/rate limit/5xx | Bounded retries with backoff; run continues; UI shows honest `not_generated` or partial status |
| Invalid model JSON | One malformed-JSON retry; schema failures reject the result instead of storing it |
| Unsupported AI citation | Corrective retry (one for most flows, two for Red Team); if still invalid, snapshot is `rejected` and no uncited AI answer is displayed |
| Insufficient evidence for a question | Ask the Case returns explicit `insufficient_evidence` with no invented answer |
| Storage download fails during ZIP | Packet still downloads; `manifest.json`/`README.md` record a warning and missing file |
| One role has no Red Team sources | Deterministic “no matching sources” summary with no citation fabrication |
| Model mismatch observed in telemetry | Guardrail changes to **review** and displays observed model IDs |
| Reused document fingerprint across cases | Review alert with link to the other owned case; upload is not blocked |

---

## Architecture

### System architecture

```mermaid
flowchart TB
    subgraph Browser["Browser"]
        CW["Consultant workspace<br/>React 19 · shadcn/base-ui · React Flow"]
        CP["Public client portals<br/>/intake/[token] · /upload/[token]"]
    end

    subgraph Next["Next.js 16.4.6 App Router"]
        UI["Server Components + Client UI"]
        RH["Route Handlers"]
        AUTH["Auth + ownership guard<br/>getClaims() + RLS"]
        PIPE["Processing pipeline<br/>bounded concurrency + SSE"]
        AI["Inference orchestration<br/>JSON schema + grounding"]
        QA["Preparation · QA · ZIP · Reports"]
    end

    subgraph Supabase["Supabase"]
        PG[("Postgres<br/>21 tables · RLS · append-only audit")]
        ST[("Private Storage<br/>documents bucket")]
        SA["Auth"]
    end

    FW["Fireworks Nexus<br/>pinned open-weight GLM vision model"]

    CW --> UI
    CP --> UI
    UI --> RH
    RH --> AUTH
    AUTH --> PG
    AUTH --> SA
    RH --> PIPE
    RH --> QA
    PIPE --> AI
    QA --> AI
    AI --> FW
    PIPE --> ST
    QA --> ST
    RH --> PG
```

### Trust boundaries

```mermaid
flowchart LR
    B["Browser"] -->|publishable key + user session| SSR["SSR / Route Handlers"]
    SSR -->|RLS-scoped reads| DB[("Postgres<br/>RLS on all 21 tables")]
    SSR -->|getClaims + owner check| ADMIN["Secret-key admin client<br/>server-only"]
    ADMIN --> DB
    ADMIN --> ST[("Private storage")]
    SSR -->|FIREWORKS_API_KEY<br/>server-only| FW["Fireworks Nexus"]
    FW -->|untrusted JSON| VAL["Zod + citation grounding"]
    VAL -->|valid only| DB
    VAL -->|rejected / not_generated| AUD["Append-only AI artifacts"]
```

**Boundary rules**

- Browser code never receives `FIREWORKS_API_KEY` or `SUPABASE_SECRET_KEY`.
- `NEXT_PUBLIC_*` is used only for browser-safe Supabase URL and publishable key.
- Authenticated reads use the SSR client so RLS is always enforced.
- The secret-key admin client is used only after `getClaims()` + case-owner verification (or token verification for public links).
- Public links store only token hashes in Postgres.
- Model output is always treated as untrusted input: strict JSON schema, Zod parsing, provenance checks, and citation allow-lists.

### Tech stack

| Layer | Technology |
| --- | --- |
| **App** | Next.js 16.4.6 App Router, `proxy.ts`, React 19.3.1, TypeScript strict, Tailwind CSS 4, shadcn/base-ui |
| **Visualization** | React Flow 13 (`@xyflow/react`) evidence graph, responsive tables/cards |
| **Data** | Supabase Postgres 21 tables, RLS, explicit grants, Supabase Auth, private Storage bucket, 60-second signed URLs |
| **Documents** | `pdfjs-dist` 6, `@napi-rs/canvas`, `sharp`, `pdf-lib` 1.17.1, `fflate` 0.8.4 for ZIP |
| **Dates** | `jalaali-js` 2.0.1 with round-trip verification |
| **Inference** | Fireworks Nexus OpenAI-compatible chat completions, pinned `accounts/fireworks/models/glm-5p3-flash`, `response_format: json_schema`, `temperature: 0` |
| **Validation** | Zod 4 + domain-specific grounding validators |
| **Testing** | Vitest 5, React Testing Library + jsdom, Playwright 1.66 |
| **Tooling** | pnpm, ESLint 10, Prettier, `tsx` scripts |

---

## AI design & guardrails

### Model and adapter behavior

- **Pinned model only:** `FIREWORKS_MODEL_ID` must be a concrete model ID; `auto` is rejected at environment validation.
- **Deterministic settings:** `temperature: 0` and `response_format: json_schema`.
- **Bounded reliability:** per-attempt timeout, retryable HTTP 429/5xx handling, exponential backoff + jitter, `Retry-After` support, one truncation retry with larger token budget, and malformed-JSON retry.
- **No raw document text in logs:** diagnostics log IDs, counts, codes, and safe messages only.

### AI task contract table

| AI task | Schema version | Grounding / validation | Failure behavior |
| --- | --- | --- | --- |
| Document extraction | `extraction_schema_v2` | Strict JSON schema + Zod coercion + page/quote provenance; one primary subject per document | Document marked failed; other documents continue |
| Candidate explanation | `explanation_schema_v1` | Supporting/conflicting fact ID allow-lists; no ranking-score probability language | `rejected` or `not_generated`; deterministic evidence remains |
| Adversarial cross-examination | `cross_examination_schema_v1` | Advocate/Prosecutor role-scoped fact ID allow-lists; parallel calls; immutable snapshot | `rejected` or `not_generated`; no AI argument displayed |
| Intake summary | `intake_summary_schema_v1` | Only supplied `question_key` values; 1 corrective retry | Answers preserved; summary `rejected` or `not_generated` |
| Smart Sorter | `document_sort_schema_v1` | Only supplied checklist IDs; confidence 0–1; reason required; vision `image_url` parts | Safe fallback with `checklistItemId: null` |
| Ask the Case | `case_answer_schema_v1` | Source ID allow-list; answered requires 1–8 citations; insufficient evidence may cite 0–4; 1 retry | `insufficient_evidence`, `rejected`, or `not_generated` |
| Adaptive follow-ups | `intake_follow_up_schema_v1` | Only answered question keys; max 3; citation set must equal used-key union; 1 retry | `rejected` or `not_generated`; separate round preserved |
| Pre-submission Red Team | `red_team_argument_schema_v1` | Role-scoped source IDs; max 600 chars; 2 corrective retries; immutable snapshot | `rejected` or `not_generated`; deterministic checklist/QA remains authoritative |

### Human-in-the-loop rules

- No AI output changes checklist status, review decisions, candidate matches, or case status by itself.
- No “verified identity”, eligibility, credibility, fraud, or approval outcome is produced.
- Ranking scores are explicitly labelled priority for review, not probability.
- Follow-ups and reminders are drafts; nothing is sent automatically.
- Exports carry non-legal-review disclaimers and provenance metadata.
- If evidence is insufficient or contradictory, the product says so plainly.

---

## Data model

### Entity relationship overview

```mermaid
erDiagram
    CLIENTS ||--o{ CASES : owns
    CASES ||--o{ CHECKLIST_ITEMS : snapshots
    CASES ||--o{ UPLOAD_LINKS : authorizes
    CASES ||--o{ DOCUMENTS : contains
    CASES ||--o{ DOCUMENT_VERSIONS : prepares
    CASES ||--o{ PROCESSING_RUNS : executes
    CASES ||--o{ QA_FINDINGS : flags
    CASES ||--o{ REMINDERS : prepares
    CASES ||--o{ INTAKE_SESSIONS : invites
    CASES ||--o{ CASE_QUESTIONS : asks
    CASES ||--o{ CANDIDATE_MATCHES : hypothesizes
    CASES ||--o{ CASE_EVENTS : audits
    INTAKE_SESSIONS ||--o{ INTAKE_ANSWERS : stores
    INTAKE_SESSIONS ||--o{ INTAKE_FOLLOW_UP_ROUNDS : generates
    CASES ||--o{ RED_TEAM_REVIEWS : snapshots
    DOCUMENTS ||--o{ PERSON_MENTIONS : extracts
    PERSON_MENTIONS ||--o{ ATTRIBUTE_FACTS : yields
    CANDIDATE_MATCHES ||--o{ MATCH_EVIDENCE : compares
    CANDIDATE_MATCHES ||--o{ CROSS_EXAMINATIONS : challenges
    CANDIDATE_MATCHES ||--o{ REVIEW_EVENTS : reviewed_by
```

### Tables grouped by responsibility

| Group | Tables | Notes |
| --- | --- | --- |
| **Cases & audit** | `cases`, `case_events`, `review_events` | `cases.is_synthetic` is constrained true in this MVP; review events are append-only for authenticated users |
| **Evidence engine** | `processing_runs`, `documents`, `person_mentions`, `attribute_facts`, `candidate_matches`, `match_evidence`, `cross_examinations` | Raw values, provenance, deterministic comparisons, immutable AI cross-examinations |
| **Client desk** | `clients`, `checklist_items`, `upload_links`, `document_versions`, `reminders` | Same-owner client guard; token hash only; derived versions separate from originals |
| **QA** | `qa_findings` | Source-linked, severity-ranked, consultant resolution state |
| **AI intake** | `intake_sessions`, `intake_answers`, `intake_follow_up_rounds` | Expiring intake token hash, answers, separate append-only follow-up rounds |
| **AI review artifacts** | `case_questions`, `red_team_reviews` | Append-only, owner-scoped SELECT, model/prompt/schema/usage metadata |
| **Total** | **21 tables** | RLS enabled on every table; writes use ownership-checked server routes |

### Database migrations

| Migration | Purpose |
| --- | --- |
| `0001_init.sql` | Core evidence schema, indexes, RLS, grants, private `documents` bucket |
| `0002_single_running_run.sql` | At most one running analysis per case |
| `0003_harden_rls_auto_enable.sql` | Revokes API-role execute on Supabase auto-RLS helper |
| `0004_cross_examinations.sql` | Append-only adversarial review records |
| `0005_client_document_desk.sql` | Clients, checklist snapshots, upload links, document assignment, owner guard |
| `0006_document_preparation.sql` | Derived document versions and `single_package` flag |
| `0007_packet_qa.sql` | Extraction signals and QA findings |
| `0008_reminders.sql` | Prepared reminder records |
| `0009_ai_intake_playbooks.sql` | Playbook snapshots, intake sessions, answers, grounded summaries |
| `0010_hackathon_stunners.sql` | Case Q&A, adaptive follow-up rounds, immutable Red Team snapshots, RLS |

> The linked demo Supabase project already has migrations `0001`–`0010` applied. For a fresh project, apply them in order with the Supabase CLI or SQL editor.

---

## API reference

### Public token-scoped routes

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/intake/[token]/answers` | Validate and save one intake answer for an active session |
| `POST` | `/api/intake/[token]/complete` | Validate required answers, generate grounded AI brief, complete session |
| `POST` | `/api/upload/[token]/classify` | Classify one file against checklist items without storing it |
| `POST` | `/api/upload/[token]/documents` | Validate and upload one or more files to checklist items |

### Authenticated case routes

| Method | Route | Purpose |
| --- | --- | --- |
| `GET/POST` | `/api/cases` | List or create owner-scoped cases |
| `GET/DELETE` | `/api/cases/[caseId]` | Load or delete an owned case |
| `POST` | `/api/demo-case` | Load the synthetic demo case |
| `GET/POST` | `/api/cases/[caseId]/documents` | List or upload consultant documents |
| `DELETE` | `/api/cases/[caseId]/documents/[documentId]` | Delete a document with storage cleanup and checklist recalculation |
| `GET` | `/api/cases/[caseId]/documents/[documentId]/file` | Redirect to a short-lived signed URL |
| `POST` | `/api/cases/[caseId]/documents/prepare` | Generate deterministic normalized/page/package versions |
| `GET` | `/api/cases/[caseId]/document-versions/[versionId]/file` | Open a prepared version via signed URL |
| `POST` | `/api/cases/[caseId]/portal-link` | Create an expiring client upload link |
| `POST` | `/api/cases/[caseId]/intake-link` | Create an expiring client intake link |
| `POST` | `/api/cases/[caseId]/checklist` | Add a custom checklist item |
| `PATCH` | `/api/cases/[caseId]/checklist/[itemId]` | Approve or reopen a checklist item |
| `POST` | `/api/cases/[caseId]/reminders` | Prepare email/WhatsApp missing-item draft |
| `POST` | `/api/cases/[caseId]/process` | Start bounded document analysis run with SSE progress |
| `GET` | `/api/cases/[caseId]/runs` | List processing runs |
| `GET` | `/api/cases/[caseId]/runs/[runId]` | Load run detail and document states |
| `GET` | `/api/cases/[caseId]/mentions` | Load mentions and extracted facts |
| `GET` | `/api/cases/[caseId]/candidates` | Load candidate matches with evidence and review history |
| `GET` | `/api/cases/[caseId]/audit` | Load chronological case + review audit timeline |
| `POST` | `/api/cases/[caseId]/qa` | Run deterministic packet QA |
| `PATCH` | `/api/cases/[caseId]/qa/[findingId]` | Resolve, dismiss, or reopen a QA finding |
| `GET` | `/api/cases/[caseId]/qa-report` | Download Markdown/JSON QA report |
| `GET` | `/api/cases/[caseId]/prepared-manifest` | Download preparation manifest |
| `GET` | `/api/cases/[caseId]/review-packet` | Download the complete Review Packet ZIP |
| `GET` | `/api/cases/[caseId]/proof-pack` | Download full source-to-audit proof pack |
| `GET` | `/api/cases/[caseId]/export` | Download case record Markdown/JSON |

### AI review & decision routes

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/cases/[caseId]/intake/follow-ups` | Generate a separate adaptive follow-up round |
| `POST` | `/api/cases/[caseId]/ask` | Grounded case-scoped Q&A with validated citations |
| `POST` | `/api/cases/[caseId]/red-team` | Immutable Advocate/Challenger packet review |
| `POST` | `/api/candidates/[candidateId]/explain` | Regenerate grounded candidate explanation |
| `POST` | `/api/candidates/[candidateId]/cross-examine` | Run role-scoped Advocate/Prosecutor cross-examination |
| `POST` | `/api/candidates/[candidateId]/review` | Record human Accept/Reject/Defer/Reopen decision |

### Error and rate-limit conventions

- Typed `AppError` codes with consistent HTTP statuses and safe messages.
- Public endpoints use in-process sliding-window rate limits keyed by token hash + client IP.
- Ask the Case, adaptive follow-ups, and Red Team use per-user sliding-window limits.
- All responses set no-store on downloads; storage access is via short-lived signed URLs.
- Validation uses strict `z.strictObject` schemas; unknown keys are rejected.

---

## Security, privacy & limitations

### Security controls

- **Auth:** Supabase Auth with verified JWT claims (`getClaims()`), not mutable session metadata.
- **Authorization:** RLS on all 21 tables; owner-scoped reads; admin writes only after ownership or token verification.
- **Public links:** 32 random bytes → base64url token; only SHA-256 hash stored; expiring; revoking previous active links when creating a new one.
- **Storage:** private bucket; server-side uploads and signed URLs; no public object URLs.
- **Uploads:** magic-byte detection (not extension trust), size/page/count limits, SHA-256 duplicate checks.
- **AI safety:** pinned model, strict JSON schema, Zod parsing, provenance checks, citation allow-lists, corrective retries, rejection states.
- **Audit:** append-only events; immutable cross-examinations and Red Team snapshots; no authenticated update/delete policies.
- **UI:** persistent synthetic-data warning, non-legal disclaimers, accessible status text (not colour-only), mobile/desktop overflow checks, reduced-motion support, visible focus.

### Explicit boundaries

- **Synthetic only:** the database constrains `cases.is_synthetic` to true. Real client data requires removing that constraint only after a full privacy, security, retention, and legal review.
- **Not legal advice:** no eligibility, credibility, fraud, or outcome determinations; no legal advice; no misrepresentation coaching.
- **Not a filing system:** nothing is submitted to a government authority; exports are consultant review artifacts.
- **Hosted inference:** AI calls go to Fireworks Nexus over synthetic demo content. This is not on-device or private inference for real records.
- **Reminders are drafts:** `mailto:` and WhatsApp deep links are generated; no provider sends messages automatically until configured.
- **Starter playbooks/checklists are editable starting points:** the consultant must verify every item against current official requirements.
- **Narrow language scope:** curated Persian/Dari ↔ Latin transliteration and Jalali ↔ Gregorian support; broad language, handwriting, and OCR coverage are future work.
- **In-process rate limiting:** suitable for a single-instance demo; production requires distributed rate limiting and abuse monitoring.
- **No billing yet:** Stripe/Razorpay and subscription seats are not wired in.

---

## Testing, evaluation & verification

### Automated verification status

| Check | Command | Result |
| --- | --- | --- |
| TypeScript strict check | `pnpm typecheck` | Passed |
| ESLint | `pnpm lint` | Passed |
| Unit + integration + component tests | `pnpm test` | **101 files · 498 tests passed** |
| Production build | `pnpm build` | Passed |
| Browser E2E | `pnpm e2e` | **6 Playwright specs passed** in 9.8 min |

### Test coverage map

| Layer | Coverage highlights |
| --- | --- |
| **Unit** | Evidence matrix comparators, Smart Sorter validation, citation validation for Ask/Follow-ups/Red Team, telemetry aggregation, review packet planning/ZIP contents, reuse detection, state machines, normalization, accessibility/components |
| **Integration** | Route handlers, RLS/ownership behavior, Fireworks adapter, extraction pipeline, intake summary, Smart Sorter service, QA service, preparation service, Review Packet ZIP route, Ask/Follow-up/Red Team routes and services |
| **Component (RTL/jsdom)** | Intake panel, follow-up panel, Evidence Matrix + Lens, Ask the Case, Red Team, AI Trust & Telemetry, Document Reuse, checklist, preparation, QA, export center, case cockpit, responsive workspace |
| **E2E (Playwright)** | Auth, synthetic demo review/audit persistence, courtroom cross-examination + proof pack, document desk + preparation/QA/reminders/exports, AI intake + answer-to-document QA, and the full judge story: follow-ups → grounded Q&A → Evidence Lens → Red Team → Review Packet ZIP → cross-case reuse |

### New judge-story E2E

`tests/e2e/hackathon-stunners.spec.ts` runs against live Supabase + Fireworks and verifies:

- Client intake completion and grounded AI brief.
- Adaptive follow-up generation with persisted separate round.
- Ask the Case grounded answer with source citations.
- Smart upload/evidence extraction and Evidence Lens conflict display.
- Red Team request, status persistence, and telemetry refresh consistency.
- Review Packet ZIP download and actual ZIP inspection (`fflate`): README, manifest, reports, document copy.
- Cross-case reuse alert after uploading the same file to a second owned case.
- Mobile `390×844` and desktop `1280×900` zero page-level horizontal overflow.
- Screenshots generated at `test-results/hackathon-stunners-mobile.png` and `test-results/hackathon-stunners-desktop.png`.

### Evaluation evidence

`pnpm eval` on the 8 synthetic fixtures (17 Dec 2026 real run, pinned `glm-5p3-flash`, 8/8 documents extracted first attempt in 29.8 s):

| Fact type | Expected | Extracted | Matched | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| name | 8 | 8 | 8 | 100% | 100% | 1.000 |
| alias | 2 | 2 | 2 | 100% | 100% | 1.000 |
| dob | 7 | 7 | 7 | 100% | 100% | 1.000 |
| document_id | 5 | 5 | 5 | 100% | 100% | 1.000 |
| place | 7 | 7 | 7 | 100% | 100% | 1.000 |
| relationship | 5 | 5 | 5 | 100% | 100% | 1.000 |

- Provenance valid rate **100%** · unexpected facts **0**
- Attribute-state accuracy **140/140** · review-label accuracy **28/28**
- Same-person recall **14/15** (the miss is `D4|D6`, deliberately `insufficient_evidence`)
- Lookalike false positives **0/7** · conflict detection **10/10** · unresolved handling **3/3 flagged, 0 auto-accepted**

**Sequential vs concurrent benchmark** (`pnpm bench`, same 8 documents/model/prompt, warm-up excluded):

| Mode | Wall time | Observed speedup |
| --- | ---: | ---: |
| sequential (limit 1) | 29,646 ms | — |
| concurrent (limit 4) | 9,995 ms | **2.97×** |

**Deterministic QA evaluation** (`pnpm eval:qa`): precision **1.0**, recall **1.0**, F1 **1.0** against `fixtures/qa-answer-key.json`.

Reports: `plans/evidence/eval-report.json`, `plans/evidence/bench-report.json`, `plans/evidence/qa-eval-report.json`.

---

## Getting started

### Prerequisites

- Node.js 22.x (pinned in `package.json` `engines.node` for Vercel)
- pnpm
- Supabase project
- Fireworks API key with access to the pinned model

```bash
pnpm install
```

### 1. Environment

Copy `.env.example` to `.env.local` (or `.env`) and fill in:

| Variable | Required | Purpose / default |
| --- | --- | --- |
| `FIREWORKS_API_KEY` | Yes | Server-only Fireworks key |
| `FIREWORKS_MODEL_ID` | Yes | Pinned model ID — `accounts/fireworks/models/glm-5p3-flash`; `auto` is rejected |
| `FIREWORKS_BASE_URL` | No | Defaults to `https://api.fireworks.ai/inference/v1` |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Browser-safe publishable key; RLS enforced |
| `SUPABASE_SECRET_KEY` | Yes | Server-only secret key; never prefix with `NEXT_PUBLIC_` |
| `MAX_DOCUMENTS_PER_CASE` | No | Default `12` (max 12) |
| `MAX_ACTIVE_CASES` | No | Default `100` |
| `MAX_FILE_SIZE_MB` | No | Default `10` |
| `MAX_PAGES_PER_DOCUMENT` | No | Default `3` |
| `MAX_CONCURRENT_DOCUMENTS` | No | Default `4` |
| `MODEL_REQUEST_TIMEOUT_MS` | No | Default `60000` |
| `MODEL_MAX_RETRIES` | No | Default `2` |
| `PREPARED_MAX_FILE_SIZE_MB` | No | Default `4` (prepared PDF/image target size) |
| `PREPARED_IMAGE_MAX_EDGE_PX` | No | Default `1600` |
| `PREPARED_PDF_PAGES_PER_PART` | No | Default `5` |
| `STALE_FINANCIAL_DOCUMENT_DAYS` | No | Default `90` |

### 2. Database

Apply all migrations in order to a fresh Supabase project:

```text
supabase/migrations/0001_init.sql
supabase/migrations/0002_single_running_run.sql
supabase/migrations/0003_harden_rls_auto_enable.sql
supabase/migrations/0004_cross_examinations.sql
supabase/migrations/0005_client_document_desk.sql
supabase/migrations/0006_document_preparation.sql
supabase/migrations/0007_packet_qa.sql
supabase/migrations/0008_reminders.sql
supabase/migrations/0009_ai_intake_playbooks.sql
supabase/migrations/0010_hackathon_stunners.sql
```

With the Supabase CLI linked to a project:

```bash
npx supabase db push --remote --skip-vault --yes
# If your CLI does not use a Supabase access token, also pass:
# --password "$SUPABASE_DB_PASSWORD"
```

Auth settings: enable Email provider; disable Confirm email for frictionless demo sign-up; set Site URL to `http://localhost:3000` locally and the production URL after deployment.

### 3. Run locally

```bash
pnpm dev
# http://localhost:3000
```

### 4. Quick demo path

1. Sign up.
2. Click **New case**, add a client, choose the **Canada study permit — India starter** playbook.
3. In **Client intake**, click **Create client intake link** and open it in a new tab.
4. Complete the one-question-at-a-time interview and submit.
5. Back in the case: review the AI brief, generate **Adaptive follow-ups**, inspect **Evidence Matrix**, ask a question in **Ask the Case**.
6. In **Client checklist**, create an upload link and upload `fixtures/synthetic-case/files/D1-passport-extract.pdf` to **Passport bio page**.
7. Click **Run analysis**; inspect **Evidence Matrix** and open the passport **Full name** cell in the **Evidence Lens**.
8. Run **Pre-submission Red Team**; review Advocate/Challenger citations or the citation-rejected fallback.
9. Click **Review packet ZIP** and inspect the downloaded bundle.
10. Create a second case, upload the same passport file, return to the first case, and see the **Document reuse alert**.

### 5. Deploy to Vercel

1. Import the repository into Vercel.
2. Add the environment variables from the table above.
3. Deploy; processing and ZIP routes use the Node.js runtime. Vercel Hobby with Fluid Compute supports the 300-second route limits used by processing/preparation.
4. In Supabase Auth URL Configuration, set the Vercel URL as Site URL and add it to Redirect URLs.
5. Run `pnpm build` locally if you want to verify the exact webpack production build used by the project.

---

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start Next.js development server |
| `pnpm build` | Production build (`next build --webpack`) |
| `pnpm start` | Serve the production build |
| `pnpm typecheck` | Strict TypeScript check |
| `pnpm lint` | ESLint |
| `pnpm test` | All Vitest unit, integration, and component tests |
| `pnpm test:unit` | Unit/component tests only |
| `pnpm test:integration` | Integration/route/service tests only |
| `pnpm e2e` | All 6 Playwright Chromium specs against live Supabase + Fireworks |
| `pnpm eval` | Evaluate extraction/reconciliation against synthetic fixtures |
| `pnpm eval:qa` | Evaluate deterministic packet QA against `fixtures/qa-answer-key.json` |
| `pnpm bench` | Sequential vs concurrent extraction benchmark |
| `pnpm smoke:extract <file>` | Live single-document extraction smoke test |
| `pnpm fixtures:generate` | Regenerate synthetic fixture files |
| `pnpm format` | Format TypeScript/TSX with Prettier |

---

## Repository map

```text
app/
  (app)/cases/                 Case list + case workspace page
  (auth)/                      Login/signup server actions
  intake/[token]/              Public mobile intake interview
  upload/[token]/              Public mobile document portal
  api/
    cases/[caseId]/            Case CRUD, checklist, intake, upload, prepare, QA, runs,
                               Ask, follow-ups, Red Team, proof pack, review packet
    upload/[token]/            Smart classify + document upload
    intake/[token]/            Save answers + complete interview
    candidates/[candidateId]/  Explain, cross-examine, review decisions
components/
  ask/                         Ask the Case panel
  evidence/                    Evidence Matrix + Lens, Document reuse alerts
  intake/                      Consultant intake panel + adaptive follow-ups
  reviews/                     Pre-submission Red Team panel
  trust/                       AI Trust & Telemetry panel
  portal/                      Public Smart Upload portal
  checklists/                  Checklist management
  preparation/                 Preparation panel
  qa/                          Packet QA panel
  workspace/                   Case cockpit, graph, candidates, inspector, Evidence Tray,
                               Export Center, Review Packet button, run controls
lib/
  ask/                         Case source assembly + answer validation
  data/                        Supabase data access (RLS reads / admin writes)
  document-reuse/              Cross-case fingerprint detection
  evidence/                    Evidence Matrix builder
  follow-ups/                  Adaptive follow-up validation
  inference/                   Fireworks adapter, prompts, schemas, grounded AI services
  ingestion/                   TXT/PDF/image preparation
  normalization/               Text, transliteration, Jalali dates, identifiers, places, relationships
  pipeline/                    Bounded concurrency, run orchestration, SSE, persistence
  playbooks/                   Versioned country/route starter playbooks
  preparation/                 Safe names, PDF/image compression, split/merge, manifests
  qa/                          Deterministic rules, service, state, report, evaluation
  red-team/                    Role-scoped source context + validation
  review-packet/               Document plan, reports, ZIP manifest builder
  smart-sort/                  Smart Sorter validation
  telemetry/                   Operational AI telemetry builder
  supabase/                    Typed Database + browser/SSR/proxy/admin clients
  proof-pack.ts                Full source-to-audit proof pack builder
supabase/migrations/           0001–0010 SQL migrations
fixtures/                      Synthetic documents + answer keys
scripts/                       eval, bench, smoke-extract, fixture generation, RLS checks
tests/
  unit/                        Vitest unit + RTL component tests
  integration/                 Service + route + schema tests
  e2e/                         6 Playwright browser specs
docs/
  assets/                      README screenshots
  superpowers/specs/           Product and redesign specifications
  superpowers/plans/           Implementation plans
plans/evidence/                Evaluation, benchmark, QA, security, and gate reports
```

---

## Roadmap

### Next 24–48 hours

- Run Red Team and Ask the Case E2E with deterministic mock fixtures in CI to complement the live-model test.
- Add Playwright projects for production build and dark mode.
- Add screenshot artifact upload in CI for visual regression review.
- Add a seeded public demo account or one-click demo reset for judges.

### Production hardening

- Replace in-process rate limiting with a distributed limiter backed by Redis/Upstash.
- Add background job queue for long document batches and durable SSE/reconnect support.
- Add malware scanning and content-disposition hardening for uploaded files.
- Add encryption/key-management review, retention policies, and data deletion verification.
- Add multi-consultant organizations, role-based access, and per-seat billing.
- Connect an official WhatsApp Business provider for reminder delivery.
- Expand OCR/handwriting coverage, language packs, and more country/route playbooks.
- Add real-world privacy/legal review before removing the synthetic-only database constraint.

---

## Hackathon details

- **Event:** Fireworks Ultra Fast Buildathon — **Indie** track
- **Model option:** Fireworks-hosted open-weight-only; pinned `accounts/fireworks/models/glm-5p3-flash` via Nexus (no router, no closed fallback)
- **Coding agent:** Codex
- **Core demo story:** messy files → Smart Sorter → Evidence Matrix conflict → Evidence Lens source → consultant resolves → Ask the Case citations → Red Team challenge → one-click Review Packet ZIP
- **Signature deep-dive moment:** `D1 ↔ D7` lookalike courtroom cross-examination → human rejection → proof-pack export
- **Evidence files:**
  - `plans/evidence/eval-report.json`
  - `plans/evidence/bench-report.json`
  - `plans/evidence/qa-eval-report.json`
  - `plans/evidence/security-review.md`
  - `plans/evidence/dod-signoff.md`
- **Additional docs:** [`docs/01-project-overview.md`](./docs/01-project-overview.md) · [`docs/02-product-requirements.md`](./docs/02-product-requirements.md) · [`docs/03-technical-design.md`](./docs/03-technical-design.md) · [`docs/superpowers/specs/2026-12-20-hackathon-stunners.md`](./docs/superpowers/specs/2026-12-20-hackathon-stunners.md)

---

<p align="center">
  <strong>IdentityGraph</strong> — evidence first, citations always, human in control.
</p>
