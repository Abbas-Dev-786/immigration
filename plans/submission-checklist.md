# Hackathon Submission Checklist

**Event:** Fireworks Ultra Fast Buildathon (Indie track)
**Deadline:** Sun 20 Dec 2026, 11:59 PM PST = **Mon 21 Dec 2026, 1:29 PM IST**
**Model option:** Fireworks-hosted **open-weight-only** — pinned `accounts/fireworks/models/glm-5p3-flash` (no router, no closed fallback)
**Coding agent:** Codex (OpenAI)
**Track:** Indie — solo/team as registered

---

## 1. Public GitHub repository

- [ ] Repo is public and contains: `README.md`, `docs/`, `plans/`, `fixtures/`, `supabase/`, `scripts/`, `tests/`, `app/`, `components/`, `lib/`.
- [x] No secrets committed: `.env` absent from history (`git log --all -- .env` empty); `.env.example` has placeholders only.
- [x] `pnpm-lock.yaml` committed; `@supabase/supabase-js` / `@supabase/ssr` pinned (exact versions).
- [x] `fixtures/answer-key.json` note: kept in repo for evaluation transparency; **never** imported by app runtime code (verified via `grep -r "answer-key" .next/static` → empty).
- [ ] `pnpm install && pnpm typecheck && pnpm test && pnpm build` succeed from a clean clone with a fresh `.env`.
- [ ] Latest commits pushed.

## 2. Demo video (HackerSquad)

- [ ] ≤ 2 minutes; follows `plans/demo-script.md` beat sheet.
- [ ] **Human speaker**, no AI voiceover.
- [ ] Shows real runs (no mocked/faked results); if anything fails, says so honestly.
- [ ] Shows: synthetic banner → 8-document packet → concurrent run → D1↔D2 evidence (transliteration + Jalali conversion + quotes + ranking breakdown + AI summary) → reject D1↔D7 lookalike → defer D5↔D8 conflict → audit timeline + run history → closing line.
- [ ] Uploaded to HackerSquad as required by the event.

## 3. Builder, track & model option

- [ ] Track: Indie.
- [ ] Coding agent: Codex (OpenAI).
- [ ] Model option: Fireworks-hosted open-weight-only; model `accounts/fireworks/models/glm-5p3-flash` stated in the submission + README.
- [ ] Project overview / description: use README + `docs/01-project-overview.md` pitch.

## 4. Private Nexus usage proof

- [ ] Redacted Fireworks/Nexus dashboard screenshot showing models used and usage/spend during the build window (16–20 Dec 2026).
- [ ] Estimated savings figure.
- [ ] Short note connecting Nexus activity to the project (concurrent extraction + grounded explanations; benchmark numbers from `plans/evidence/bench-report.json`).
- [ ] Measured vs estimated clearly distinguished; no fabricated usage; screenshot is private (not in the public repo).

## 5. Final verification before submitting

- [x] `supabase/migrations/0002_single_running_run.sql` applied.
- [x] `supabase/migrations/0003_harden_rls_auto_enable.sql` applied; advisor rerun shows only the Free-plan `auth_leaked_password_protection` accepted-risk warning.
- [ ] Vercel deployment live with env vars; production smoke passed (signup → load demo → run → review → export).
- [ ] `plans/evidence/eval-report.json` and `bench-report.json` present.
- [ ] `pnpm typecheck && pnpm test && pnpm e2e && pnpm build` green.
- [ ] Re-read the current hackathon rules page; submit before the deadline.
