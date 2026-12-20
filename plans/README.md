# IdentityGraph — Implementation Plans

This folder is the execution blueprint for building the IdentityGraph hackathon
MVP from the current scaffold to a deployed, demo-ready, submission-ready
product. It is derived from the three planning documents in `docs/`, the
human-authored ground truth in `fixtures/answer-key.json`, the current
hackathon rules, the Fireworks Nexus documentation, and the Supabase skills
installed in `.agents/skills/`.

## Read in this order

| # | Document | What it is |
|---|---|---|
| 0 | [`00-master-implementation-plan.md`](./00-master-implementation-plan.md) | The single source of truth: locked decisions, architecture, phases, gates, timeline, risks, Definition of Done |
| 1 | [`01-skills-and-evidence-register.md`](./01-skills-and-evidence-register.md) | Skills discovered via `find-skills` (with verdicts + install commands) and the evidence register every plan decision traces to |
| 2 | [`02-architecture-and-contracts.md`](./02-architecture-and-contracts.md) | Exact contracts: env vars, API routes, SSE events, model JSON schemas, comparison states, scoring config v1, state machines, error codes, persistence mapping |
| 3 | [`phase-01-foundations-auth-data.md`](./phase-01-foundations-auth-data.md) | Auth, Supabase clients, proxy, data layer, case CRUD, app shell, demo loader |
| 4 | [`phase-02-ingestion-extraction.md`](./phase-02-ingestion-extraction.md) | File validation, hybrid text/vision ingestion, Fireworks adapter, structured extraction, bounded concurrency, process run |
| 5 | [`phase-03-normalization-reconciliation.md`](./phase-03-normalization-reconciliation.md) | Deterministic normalization, Jalali conversion, comparison engine, scoring v1, candidate generation |
| 6 | [`phase-04-explanation-graph-review-ui.md`](./phase-04-explanation-graph-review-ui.md) | Grounded explanations, candidates/review/audit APIs, evidence graph, comparison panel, review actions, audit timeline |
| 7 | [`phase-05-evaluation-benchmark-demo.md`](./phase-05-evaluation-benchmark-demo.md) | Evaluation vs answer key, sequential-vs-concurrent benchmark, demo script, polish |
| 8 | [`phase-06-hardening-deploy-submission.md`](./phase-06-hardening-deploy-submission.md) | Security review, advisors, Vercel deploy, submission checklist, DoD sign-off |
| 9 | [`traceability-matrix.md`](./traceability-matrix.md) | Every FR / TDD requirement / DoD item → phase → verification evidence |

## Status legend

- `☐ pending` — not started
- `◐ in progress` — work underway, gate not yet passed
- `☑ done` — implementation complete **and** evidence artifact recorded in `plans/evidence/`
- `⚠ blocked` — waiting on an external action (see "User actions" in the master plan)

## Phase status

| Phase | Status | Gate evidence artifact |
|---|---|---|
| 0 — Docs, fixtures, schema, scaffold, env | ☑ done | `fixtures/synthetic-case/files/*` (8 files), `fixtures/answer-key.json`, `supabase/migrations/0001_init.sql`, `.env` var names |
| 1 — Foundations: auth + data + cases | ☑ done | `plans/evidence/phase-01-gate.md` |
| 2 — Ingestion + extraction pipeline | ☑ done | `plans/evidence/phase-02-gate.md` |
| 3 — Normalization + reconciliation | ☑ done (live 28/11/6/1/10 matches answer key) | `plans/evidence/phase-03-gate.md` |
| 4 — Explanation + graph + review UI | ☑ done (E2E 2/2 passed) | `plans/evidence/phase-04-gate.md` |
| 5 — Evaluation + benchmark + demo | ☑ done (eval PASS; bench 2.97× observed) | `plans/evidence/phase-05-gate.md` |
| 6 — Hardening + deploy + submission | ◐ hardening, migrations, advisor check, benchmark, and bundle hygiene done; pending Vercel deploy + production smoke, demo video, Nexus proof, submission | `plans/evidence/phase-06-gate.md` |

## Execution loop (per phase)

1. Read the phase document and the contracts it references in
   `02-architecture-and-contracts.md`.
2. Load any skill listed for the phase (`SKILL.md`) before writing code.
3. Implement deliverables in the order listed.
4. Run the **Verification & Evidence Gate** commands exactly as written.
5. Write `plans/evidence/phase-0X-gate.md`: commands run, raw outputs
   (or links to raw files), pass/fail per criterion, deviations.
6. Tick the phase in the table above. Do not start the next phase until the
   gate passes or a deviation is recorded with rationale.

## Ground rules

- `fixtures/answer-key.json` is **never** sent to a model and **never** loaded
  by application runtime code. Only `scripts/eval.ts`, `scripts/bench.ts` and
  tests may read it.
- Raw extracted values are immutable; normalization never overwrites them.
- No "verified identity" state, no auto-merge, no legal conclusions anywhere in
  code, schema, API or UI copy.
- Model output is untrusted input: every model response is Zod-validated before
  persistence.
- Secrets never leave the server: `SUPABASE_SECRET_KEY`, `FIREWORKS_API_KEY`
  only in server-only modules (`import "server-only"`). No `NEXT_PUBLIC_*`
  secret.
- Every gate produces an evidence file; a phase is not done without one.

## Evidence folder convention

```
plans/evidence/
  phase-0X-gate.md        # human-readable gate record (commands + results)
  typecheck.txt           # raw output of `pnpm typecheck`
  vitest-phase-0X.txt     # raw output of `pnpm test`
  eval-report.json        # output of `pnpm eval` (Phase 5)
  bench-report.json       # output of `pnpm bench` (Phase 5)
  build.txt               # raw output of `pnpm build` (Phase 6)
  e2e.txt                 # raw output of `pnpm e2e` (Phase 4–5)
  security-review.md      # findings + resolutions (Phase 6)
  dod-signoff.md          # Definition of Done sign-off (Phase 6)
```

## Feature extensions

| Document | What it adds |
|---|---|
| [`../docs/superpowers/specs/2026-12-17-adversarial-courtroom-proof-pack-design.md`](../docs/superpowers/specs/2026-12-17-adversarial-courtroom-proof-pack-design.md) | Approved design for the Adversarial Identity Courtroom and Filing-Grade Proof Pack |
| [`../docs/superpowers/plans/2026-12-17-adversarial-courtroom-proof-pack.md`](../docs/superpowers/plans/2026-12-17-adversarial-courtroom-proof-pack.md) | Task-by-task implementation plan for both features |
| [`../docs/superpowers/specs/2026-12-20-client-document-desk.md`](../docs/superpowers/specs/2026-12-20-client-document-desk.md) | Product direction and safety boundaries for the Client Document Desk |
| [`../docs/superpowers/plans/2026-12-20-client-document-desk.md`](../docs/superpowers/plans/2026-12-20-client-document-desk.md) | Phase-by-phase plan for checklist collection, secure client upload links, file preparation, QA, and pilot hardening |
| [`evidence/phase-08-preparation-qa-reminders-gate.md`](./evidence/phase-08-preparation-qa-reminders-gate.md) | Verification gate for deterministic preparation, packet QA, reminders, rate limiting, and plan caps |
| [`../docs/superpowers/specs/2026-12-20-ai-intake-playbooks.md`](../docs/superpowers/specs/2026-12-20-ai-intake-playbooks.md) | AI-guided intake and versioned playbook engine design |
| [`../docs/superpowers/plans/2026-12-20-ai-intake-playbooks.md`](../docs/superpowers/plans/2026-12-20-ai-intake-playbooks.md) | Phase-by-phase implementation plan for intake playbooks, public interview, AI summary, and answer-to-document QA |
