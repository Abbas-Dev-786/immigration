# AI-Guided Intake and Playbook Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add a playbook-driven, AI-guided client intake interview to the Client Document Desk, including grounded summaries and answer-to-document QA.

**Architecture:** Keep playbooks as versioned, typed catalog data. Snapshot `playbook_key` and `playbook_version` onto cases. Store public intake sessions with hashed expiring tokens and answer rows. A public token route saves answers and invokes the existing pinned Fireworks adapter for a grounded summary. Consultant pages read through RLS and show the intake, summary, and follow-ups.

**Tech Stack:** Next.js 16, React 19, TypeScript strict, Supabase Postgres/Auth, Zod 4, Fireworks structured outputs, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-ai-intake-playbooks.md`

## Global Constraints

- No eligibility decisions, approval predictions, legal advice, or coaching to misrepresent.
- Every playbook is a starter that the consultant verifies against current requirements.
- Intake tokens: 32 random bytes, base64url; only SHA-256 hashes persisted.
- Public intake pages expose only case title, client display name, playbook prompts, and that session's answers/summary.
- AI summary citations must be validated against supplied question keys; deterministic answers remain authoritative.
- Existing Document Desk, preparation, QA, and courtroom behaviour must remain green.

## Review Focus

- Expired/revoked intake links must not reveal case data or accept answers.
- A question key from another playbook must be rejected.
- Required answers must be enforced before completion.
- Model failure or invalid citations must preserve answers and return a non-valid summary status.
- Repeated answers to the same question must update rather than duplicate.
- Intake-to-document QA must compare only same-type canonical facts and cite both intake question and document fact.

---

## Phase 1 — Playbooks, schema, and answer validation

### Task 1: Add playbook catalog and checklist templates

**Files:**
- Create: `lib/playbooks/catalog.ts`
- Modify: `lib/checklists/templates.ts`
- Test: `tests/unit/playbooks.test.ts`

- [x] Write failing tests for unique playbook keys, version metadata, valid template references, starter-copy safety, and unique question keys.
- [x] Add Canada visitor visa and UK student visa starter checklist templates.
- [x] Add three versioned starter playbooks with factual intake questions and canonical keys (`full_name`, `date_of_birth`, `passport_number`, `passport_expiry`).
- [x] Run focused tests.

### Task 2: Intake schema and types

**Files:**
- Create: `supabase/migrations/0009_ai_intake_playbooks.sql`
- Modify: `lib/supabase/database.types.ts`, `lib/types.ts`, `lib/audit.ts`
- Test: `tests/unit/intake.test.ts`

- [x] Write failing tests for answer validation, missing required detection, and canonical fact mapping.
- [x] Add `cases.playbook_key`, `cases.playbook_version`, `intake_sessions`, `intake_answers`, indexes, RLS, and grants.
- [x] Add types and pure `lib/intake/answers.ts`.
- [x] Run focused tests.

## Phase 2 — Intake links, public interview, and AI summary

### Task 3: Intake data and token routes

**Files:**
- Create: `lib/data/intakes.ts`
- Create: `app/api/cases/[caseId]/intake-link/route.ts`
- Create: `app/api/intake/[token]/answers/route.ts`
- Create: `app/api/intake/[token]/complete/route.ts`
- Test: `tests/integration/intake-routes.test.ts`

- [x] Write failing tests for expiring/revoked link resolution, cross-playbook question rejection, upsert answer, and required completion guard.
- [x] Implement token creation/revocation, active-link resolution, answer upsert, and completion persistence.
- [x] Append audit events for link creation and completion.
- [x] Run focused route tests.

### Task 4: Grounded AI intake summary

**Files:**
- Create: `lib/intake/summary.ts`
- Create: `lib/inference/intake-summary.ts`
- Modify: `lib/inference/schemas.ts`, `lib/inference/prompts.ts`
- Test: `tests/unit/intake-summary.test.ts`, `tests/integration/intake-summary-service.test.ts`

- [x] Write failing tests for valid/invalid citations, unknown keys, empty fields, and retry/fallback behaviour.
- [x] Add JSON schema + prompt that uses only supplied answers and cites question keys.
- [x] Validate summary/follow-up citations; retry once; persist `valid` / `rejected` / `not_generated` without losing answers.
- [x] Run focused tests.

### Task 5: Public intake UI and consultant panel

**Files:**
- Create: `app/intake/[token]/page.tsx`
- Create: `components/intake/client-intake-interview.tsx`
- Create: `components/intake/intake-panel.tsx`
- Modify: `app/(app)/cases/[caseId]/page.tsx`, `components/workspace/case-cockpit.tsx`, `components/workspace/audit-timeline.tsx`
- Test: `tests/unit/client-intake-interview.test.tsx`, `tests/unit/intake-panel.test.tsx`

- [x] Write failing component tests for question progression, save/resume, completion summary, and consultant link/summary display.
- [x] Implement mobile-first one-question-at-a-time interview and consultant intake panel.
- [x] Run component tests.

## Phase 3 — Case creation, QA comparison, and browser E2E

### Task 6: Playbook-aware case creation

**Files:**
- Modify: `app/api/cases/route.ts`, `lib/data/cases.ts`, `components/cases/create-case-dialog.tsx`
- Test: `tests/integration/client-document-desk-routes.test.ts`

- [x] Write failing test that `playbook_key` snapshots key/version and derives checklist template.
- [x] Replace checklist picker with playbook picker while retaining legacy `template_key` API compatibility.
- [x] Update existing E2E helper selectors.

### Task 7: Answer-to-document QA

**Files:**
- Modify: `lib/qa/rules.ts`, `lib/qa/service.ts`, `lib/qa/admin-runner.ts`
- Test: `tests/unit/qa-rules.test.ts`, `tests/integration/qa-service.test.ts`

- [x] Write failing tests for intake name/DOB/passport/expiry conflicts and non-conflicts.
- [x] Compare canonical intake facts against extracted document facts with source-linked evidence.
- [x] Preserve findings across reruns and expose intake question keys in evidence.

### Task 8: Verification and browser E2E

- [ ] Apply migration `0009` to Supabase.
- [ ] Add Playwright spec for playbook case → intake link → interview → summary → consultant view → QA conflict.
- [ ] Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm e2e`.
