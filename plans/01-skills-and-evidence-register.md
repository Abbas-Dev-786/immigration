# Skills & Evidence Register

**Purpose:** record (a) which agent skills were discovered with the
`find-skills` workflow, why each is or is not adopted, and how to install it;
and (b) the evidence every planning decision in this folder traces back to.

**Date:** 16 December 2026
**Discovery method:** the `find-skills` skill (`~/.agents/skills/find-skills/SKILL.md`)
directs: understand the need → check the skills.sh leaderboard → search →
verify install count, source reputation and stars → present options → offer to
install. The sandbox I run in has no outbound network, so `npx skills find`
could not be executed here; the same skills.sh catalog was queried through web
search on 16 Dec 2026. Install commands below are for you to run in your
terminal (project-level, matching how `supabase` skills were installed into
`.agents/skills/` with `skills-lock.json`).

---

## 1. Already installed in this repo (`.agents/skills/`, tracked in `skills-lock.json`)

| Skill | Source | Version | Used in | How it shapes the build |
|---|---|---|---|---|
| `supabase` | `supabase/agent-skills` | 0.1.2 | P1, P2, P4, P6 | Publishable key in browser, secret key server-only; Next 16 `proxy.ts` + `getClaims()`; RLS on every public table; `TO authenticated` + ownership predicate; UPDATE `USING` + `WITH CHECK`; `(select auth.uid())`; no `SECURITY DEFINER` in `public`; explicit Data API grants; append-only via absent UPDATE/DELETE policies; pin versions + commit lockfile; verify fixes |
| `supabase-postgres-best-practices` | `supabase/agent-skills` | 1.1.1 | P0, P1, P6 | Every FK indexed; least-privilege grants; RLS performance patterns (scalar-subquery `auth.uid()`); constraint + index review |

## 2. Already available globally in this environment (no install needed)

| Skill | Used in | Why |
|---|---|---|
| `superpowers:test-driven-development` | P3, P4 | Pure modules (normalization, scoring, state machine) written test-first |
| `superpowers:systematic-debugging` | any | Root-cause before patching when a gate fails |
| `superpowers:verification-before-completion` | every gate | No "done" without command output as evidence |
| `superpowers:executing-plans` / `writing-plans` | execution loop | Phase docs are the plan; gate files are the execution log |
| `superpowers:requesting-code-review` / `receiving-code-review` | P4, P6 | Self-review pass before deploy |
| `shadcn` (`~/.agents/skills/shadcn`) | P1, P4 | shadcn v4 / base-ui composition rules (this scaffold uses `@base-ui/react`, `style: base-luma`, `cn` from `cn`) |
| `ui-theme-designer:ui-theme-designer-design-tokens` | P4 | Token consistency for status colours |
| `no-ai-slop` | P4, P5 | UI copy discipline ("Match ranking score", "AI-generated summary") |
| `security-engineering`, `production-readiness` | P6 | Pre-deploy review checklists |

## 3. Discovered via skills.sh — recommended installs

Ranked by relevance × trust (install count, source reputation, stars) per
`find-skills` Step 4. "Adopt" = listed in a phase's skill set.

| Skill | Source | Signals (16 Dec 2026) | Relevant to | Verdict |
|---|---|---|---|---|
| `vercel-react-best-practices` | `vercel-labs/agent-skills` | **995K installs**, Vercel official | P1, P4 — React 19 / Next 16 performance & server/client boundaries | **Adopt** |
| `web-design-guidelines` | `vercel-labs/agent-skills` | **990K installs**, Vercel official | P4 — accessibility/UX audit of workspace UI | **Adopt** |
| `vercel-composition-patterns` | `vercel-labs/agent-skills` | **511K installs**, Vercel official | P4 — component composition for workspace panels | **Adopt** |
| `shadcn` | `shadcn-ui/ui` | **188.8K installs**, official shadcn | P1, P4 — correct base-ui component usage | **Adopt** (also globally available) |
| `react-flow` | `framara/react-flow-skill` | 935 installs, 57 ★, MIT; states review against `@xyflow/react` 12.12 | P4 — evidence graph (nodes, edges, handles, layout) | **Adopt with caution** (<1K installs): use for API accuracy; fall back to official React Flow docs if anything conflicts |
| `web-security-review` | `owasp/secure-agent-playbook` | Official OWASP org (60 ★) | P6 — OWASP review of auth, uploads, injection, access control | **Adopt** |
| `vitest` | `antfu/skills` | 12K installs, 204 ★, Anthony Fu (Vite/Vue core team) | P1–P5 — Vitest config & patterns | **Adopt** |
| `playwright-skill` | `lambdatest/agent-skills` | 597 installs, 409 ★ | P4–P5 — E2E authoring | Optional — Playwright docs + superpowers TDD suffice; install if E2E flakiness appears |
| `reactflow-fundamentals` | `thebushidocollective/han` | 202 ★ | P4 — alternative graph skill | Not adopted (one graph skill is enough) |
| `deploy-to-vercel` | `vercel-labs/agent-skills` | 229K installs | P6 — deploy checklist | Optional |

### Install commands (run from repo root; `-y` skips prompts)

```bash
npx skills add vercel-labs/agent-skills@vercel-react-best-practices -y
npx skills add vercel-labs/agent-skills@web-design-guidelines -y
npx skills add vercel-labs/agent-skills@vercel-composition-patterns -y
npx skills add shadcn-ui/ui@shadcn -y
npx skills add framara/react-flow-skill@react-flow -y
npx skills add owasp/secure-agent-playbook@web-security-review -y
npx skills add antfu/skills@vitest -y
# optional
npx skills add lambdatest/agent-skills@playwright-skill -y
npx skills add vercel-labs/agent-skills@deploy-to-vercel -y
```

### Phase → skill usage map

| Phase | Skills loaded before coding |
|---|---|
| P1 Foundations | `supabase`, `shadcn`, `vercel-react-best-practices`, `vitest` |
| P2 Ingestion + extraction | `supabase`, `superpowers:test-driven-development`, `vitest` |
| P3 Normalization + reconciliation | `superpowers:test-driven-development`, `superpowers:verification-before-completion`, `vitest` |
| P4 Explanation + graph + review UI | `shadcn`, `react-flow`, `vercel-composition-patterns`, `web-design-guidelines`, `vercel-react-best-practices`, `no-ai-slop` |
| P5 Evaluation + benchmark + demo | `web-design-guidelines`, `superpowers:verification-before-completion` |
| P6 Hardening + deploy + submission | `owasp:web-security-review`, `supabase`, `supabase-postgres-best-practices`, `security-engineering`, `production-readiness` |

---

## 4. Evidence register

Every requirement enforced by the plan carries an ID so phase gates can cite it.

| ID | Source (path / §) | Requirement extracted | Enforced in |
|---|---|---|---|
| E01 | `docs/01-project-overview.md` §8 | In-scope / out-of-scope MVP boundaries | Master §13; all phase "Not in this phase" |
| E02 | `docs/01-project-overview.md` §9 | Product / technical / demo success criteria | Gates G1–G6 |
| E03 | `docs/01-project-overview.md` §10 | Main risks (false match, hallucination, variability, calendar, transliteration, privacy) | Master §9 R3–R8 |
| E04 | `docs/01-project-overview.md` §11 | Six product principles (evidence before inference, uncertainty is a feature, no silent merges, preserve originals, separate model vs deterministic, narrow before broad) | Contracts; P3; P4 |
| E05 | `docs/02-product-requirements.md` FR-01…FR-13 | Functional requirements P0 (FR-01…FR-12) + P1 export (FR-13) | `traceability-matrix.md` |
| E06 | PRD §4 | Permission model: only user actions accept/reject/defer; results always provisional; no verified state | P4 state machine; UI copy audit |
| E07 | PRD §13–§14 | Desktop layout, graph entities/edge states, candidate panel contents, security/privacy hackathon mode | P1 shell; P4 workspace |
| E08 | PRD §15 | Error handling matrix (11 failure modes) | Contracts §11; P2 |
| E09 | PRD §16 | Testing strategy: unit, integration, E2E, evaluation | P1–P5 gates |
| E10 | PRD §20 | Definition of Done checklist (12 items) | Master §12; `dod-signoff.md` |
| E11 | `docs/03-technical-design.md` §2 | 8 architecture principles (explicit model, model vs code, provenance, no silent merge, bounded parallelism, fail locally, reproducible evaluation, demo-safe data) | Master §3; all phases |
| E12 | TDD §4 | Trust boundaries; model output untrusted; original vs interpretation separated | Master §4; Contracts |
| E13 | TDD §5 | Runtime configuration & env var names/limits | Contracts §2 |
| E14 | TDD §6 | Data model: 8 tables + enums + fields | `supabase/migrations/0001_init.sql`; Contracts §3 |
| E15 | TDD §7.1–7.4 | Nexus adapter rules; extraction & explanation JSON contracts; no fabricated offsets; validate IDs/enums/lengths/page ranges | Contracts §6–§7; P2/P4 |
| E16 | TDD §7.5 | Bounded worker pool, per-task timeout/retry/backoff, continue on failure, idempotent retries | Contracts §8; P2 |
| E17 | TDD §7.6 | Sequential vs concurrent benchmark on same fixture, report observed results | P5 `bench.ts` |
| E18 | TDD §8.1–8.4 | File validation (magic bytes, limits, SHA-256), text-first ingestion, optional image path rules, provenance rules (4 required fields) | Contracts §9; P2 |
| E19 | TDD §9.1–9.3 | Non-destructive name normalization; `ParsedDate` struct; supported calendars only; partial precision rules; identifier comparability | Contracts §5; P3 |
| E20 | TDD §10.1–10.4 | Unit of comparison (cross-doc mentions), all-pairs for fixture, 5 comparison states, weights 35/30/20/10/5, renormalize/coverage, hard conflict surfaced, name-only not strong, breakdown stored, config versioned, 4 review labels | Contracts §4–§5; P3 |
| E21 | TDD §11 | Explanation receives only fact IDs/excerpts/states; must not invent; validate citations; fallback to deterministic display; label as AI-generated | Contracts §7; P4 |
| E22 | TDD §12 | API surface (illustrative routes; chosen routing convention) | Contracts §1 |
| E23 | TDD §13 | Workspace layout, graph node/edge types & states, candidate detail contents, text+icon alongside colour | P4 |
| E24 | TDD §14 | Security/privacy hackathon mode (synthetic only, visible notice, server-side keys, private storage, no text/secret logging, delete case) | P1, P6 |
| E25 | TDD §15 | Failure → handling mapping (12 rows) | Contracts §11; P2 |
| E26 | TDD §16 | Unit/integration/E2E/evaluation test catalogue | P1–P5 |
| E27 | TDD §17 | Five-day implementation plan priorities (end-to-end reliability first) | Master §8 |
| E28 | TDD §18 | 2-minute demo narrative | P5 demo script |
| E29 | TDD §19 | Build risks & scope controls | Master §9 |
| E30 | TDD §20 | Definition of done (same 12 items) | Master §12 |
| E31 | TDD App. A | Extraction & explanation system-instruction guardrails | `lib/inference/prompts.ts` |
| E32 | `fixtures/answer-key.json` | Ground truth: 8 docs, expected facts, 28 link classes, 28 state vectors, 28 v1 labels, 3 unresolved cases | P3 matrix tests; P5 eval; never runtime |
| E33 | Hackathon rules (verified 16 Dec 2026) | Deadline 20 Dec 11:59 PM PST; new project; meaningful Nexus use; open-weight-only model option; public repo; HackerSquad human demo video; private Nexus usage proof; honest evidence | Master §8, §11; P6 checklist |
| E34 | Fireworks Nexus docs (verified) | Chat Completions endpoint + Bearer auth; `response_format` json_schema; schema subset; structured outputs disable reasoning; `finish_reason === "length"` truncation risk; GLM 5.3 Flash vision / 1M ctx / serverless | Contracts §6; `lib/inference/fireworks.ts` |
| E35 | Supabase skill v0.1.2 | Publishable vs secret keys; Next 16 `proxy.ts` + `getClaims()`; RLS checklist; no SECURITY DEFINER in public; grants; append-only via missing policies; pin + lockfile | Master §3 D3–D4, D10; migration; P1 |
| E36 | Postgres best practices v1.1.1 | FK indexes; least privilege; RLS performance (`(select auth.uid())`) | `supabase/migrations/0001_init.sql` |
| E37 | Current scaffold inspection (16 Dec) | Next 16.4.6, React 19.3.1, Tailwind 4, shadcn `base-luma` on `@base-ui/react`, no `src/`, `@/*` alias, `cn` from `cn`, existing UI primitives; extra deps not yet installed | Contracts §12; P1 prerequisite |
| E38 | Current `.env` inspection (16 Dec) | `FIREWORKS_MODEL_ID=accounts/fireworks/models/glm-5p3-flash`; `FIREWORKS_BASE_URL`; `NEXT_PUBLIC_SUPABASE_URL`; `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; `SUPABASE_SECRET_KEY`; limits 12/10/3/4/60000/2 | Contracts §2 |
