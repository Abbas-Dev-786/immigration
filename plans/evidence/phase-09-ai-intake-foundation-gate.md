# Phase 9 — AI-guided intake and playbook foundation gate

**Date:** 2026-12-20  
**Branch:** `feat/ai-intake-playbooks`  
**Spec:** `docs/superpowers/specs/2026-12-20-ai-intake-playbooks.md`  
**Plan:** `docs/superpowers/plans/2026-12-20-ai-intake-playbooks.md`

## Scope implemented

- Versioned starter playbook catalog for Canada study permit (India starter), Canada visitor visa, and UK student visa.
- Added Canada visitor and UK student starter checklist templates.
- `cases.playbook_key`, `cases.playbook_version` snapshots; playbook-aware case creation derives the checklist template.
- Migration `0009_ai_intake_playbooks.sql`: expiring intake sessions, hashed tokens, answer rows, RLS owner-scoped SELECT.
- Public `/intake/[token]` one-question-at-a-time mobile interview with save/resume.
- Public APIs for saving answers and completing the interview.
- Grounded AI intake summary via pinned Fireworks model, validated question-key citations, one corrective retry, and graceful `not_generated`/`rejected` handling.
- Consultant `IntakePanel` showing playbook context, link creation, answers, AI case brief, and follow-ups.
- Answer-to-document QA for canonical intake facts (name, DOB, passport number, passport expiry) compared against extracted document facts.

## Verification completed

| Command | Result |
|---|---|
| `pnpm typecheck` | PASS |
| `pnpm lint` | PASS (0 errors, 0 warnings) |
| `pnpm test` | PASS — 78 files, 423 tests |
| `pnpm build` | PASS — Next.js 16.4.6 production build; intake routes present |
| `pnpm e2e` | PASS — 5 Chromium specs, 5 passed in 7.6m against live Supabase + Fireworks; includes new AI intake flow |

## Live E2E verification

- Migration `0009_ai_intake_playbooks.sql` applied.
- New Playwright spec: `tests/e2e/ai-intake.spec.ts`.
- Covers playbook case creation → secure intake link → 13-question mobile interview → grounded AI case brief → consultant answers/brief view → upload → analysis → intake-to-document QA findings → audit and responsive checks.
- Full Playwright suite: 5 passed in 7.6m.


## UI/UX review pass (20 Dec 2026)

Reviewed rendered mobile (390×844) and desktop (1280×900) intake screens and fixed:

- Consultant panel hierarchy: AI brief now appears before raw answers; key facts use a compact definition grid; follow-up questions are compact; raw answers are collapsed behind a native disclosure.
- Completed-session action clarity: “Replace intake link” is now an outline action and explains that the full link is only shown at creation and replacement revokes the previous link.
- Empty/open state honesty: zero-answer sessions show “Not started”; completed sessions without a brief show a clear unavailable/rejected notice.
- Public interview UX: welcome sets time and question expectations, progress starts at 1/N, final submission explains the brief-generation wait, completion uses semantic headings and a “What happens next” block.
- Accessibility: answer controls reference help/required/error text via `aria-describedby`; question changes announce through a polite live region; headings and reading order are clearer.
- Create-case dialog: playbook options are shorter and no longer clip on mobile; the selection summary shows version, question count, and checklist item count.
- Correctness/hardening: passport expiry is optional for clients without a passport/known date; expired intake sessions are rejected; public intake answer/complete endpoints have rate limits.

Re-verified after UI changes: `pnpm typecheck`, `pnpm lint`, `pnpm test` (427 tests), `pnpm build`, and `pnpm e2e` (5 passed, 7.6m).
