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

## Pending external steps

- Apply `supabase/migrations/0009_ai_intake_playbooks.sql` to the live Supabase project.
- Add and run the browser E2E for playbook case → intake link → public interview → AI brief → consultant view → answer-to-document QA.
- Rerun the full Playwright suite after migration `0009`.
