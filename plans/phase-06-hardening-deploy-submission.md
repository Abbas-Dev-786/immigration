# Phase 6 — Hardening, Deployment & Submission

**Status:** ☐ pending
**Est. effort:** ~3 h (+ submission pack)
**Depends on:** Phase 5 gate (G5) passed
**Skills to load first:** `owasp:web-security-review`, `supabase`, `supabase-postgres-best-practices`, `security-engineering`, `production-readiness`
**Requirements covered:** TDD §14, §19; PRD §14; PRD §20 / TDD §20 Definition of Done; hackathon submission rules

---

## 1. Goal

Ship a safe, deployed, submittable product: security review passed, Supabase
advisors clean, Vercel deployment live and smoke-tested, README accurate, and a
complete submission pack (public repo, demo video, Nexus usage proof, track and
model-option disclosure, Definition of Done sign-off).

## 2. Prerequisites

- G5 green; eval + bench reports in `plans/evidence/`.
- User has: GitHub repo (public), Vercel account, HackerSquad account, access
  to the Fireworks Nexus dashboard for usage proof.

## 3. Deliverables

### 3.1 Security review (`plans/evidence/security-review.md`)

Run the `web-security-review` skill checklist over the whole app and record
findings + resolutions:

| Area | Check |
|---|---|
| Access control (BOLA/IDOR) | Every route handler: `requireUser()` → ownership via case → only then admin client. Candidate/review/explain routes verify candidate→case→owner. 404 (not 403) for foreign resources. |
| Auth/session | `getClaims()` everywhere; proxy guards `/cases*`; signout clears session; no auth decisions from `user_metadata`. |
| Secrets | `SUPABASE_SECRET_KEY` + `FIREWORKS_API_KEY` only in `server-only` modules; `grep -r "sb_secret\|fw_" .next/static` → empty; `.env*` gitignored; `.env.example` has placeholders only. |
| Uploads | Magic-byte validation, size/count/page limits, no ZIP/executables, SHA-256, never executed, stored in private bucket; filenames sanitized for display; signed URLs 60 s. |
| Injection / XSS | No `dangerouslySetInnerHTML`; Supabase parameterized queries; model output rendered as text. |
| SSRF | No user-supplied URLs fetched; Fireworks base URL fixed by env; storage paths constructed server-side. |
| Abuse / cost | `RUN_IN_PROGRESS` guard; `MAX_*` limits; `max_tokens` caps; max pairs cap; explanation concurrency cap. |
| Logging | No document text, prompts with content, tokens or secrets in logs/errors; error responses use codes + safe messages. |
| Data handling | Synthetic-only banner; delete case removes DB rows (cascade) + storage objects; no answer key in runtime bundle (`grep -r "answer-key" .next/static` → empty). |
| Headers (`next.config.ts`) | `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` (or `frame-ancestors 'none'`), `Permissions-Policy` minimal. |
| Supabase | RLS enabled on all 9 public tables; no `SECURITY DEFINER`; `review_events` has no UPDATE/DELETE policies; run `supabase db advisors` (or Dashboard → Advisors) → resolve warnings. |

### 3.2 `next.config.ts` final

- `serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "sharp"]`
- `outputFileTracingIncludes` for `/api/demo-case` fixtures (and `/api/cases/[caseId]/process` if needed)
- `headers()` with security headers above
- Keep `maxDuration = 300` exported on the process route.

### 3.3 Vercel deployment (user-driven; record evidence)

1. Push repo to GitHub (public) — confirm `.env*` absent from git history.
2. Vercel → import repo → framework Next.js (auto).
3. Environment variables (Production + Preview): `FIREWORKS_API_KEY`,
   `FIREWORKS_MODEL_ID`, `FIREWORKS_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, limits.
4. Supabase Auth → URL Configuration: add the Vercel production URL to Site URL
   + Redirect URLs.
5. Deploy → production smoke test (below) → capture URL + screenshots.

Production smoke (record in `phase-06-gate.md`):
signup with a fresh email → Load synthetic demo case → Run analysis (concurrent)
→ run completes (all 8) → accept D1–D2 → reject D1–D7 → defer D5–D8 → reload →
state persists → export JSON downloads → delete case works.

### 3.4 README.md (rewrite)

Sections: what IdentityGraph is / is not; features; architecture diagram;
data flow; stack + pinned model; setup (env table, Supabase migration, auth
settings, `pnpm install`, `pnpm dev`); scripts (`test`, `e2e`, `eval`, `bench`,
`fixtures:generate`); demo walkthrough + `plans/demo-script.md` link; evaluation
summary (numbers from reports, honestly); limitations + synthetic-data notice;
security notes; repository map; hackathon info (track, coding agent, model
option, Nexus usage); links to `docs/` and `plans/`.

### 3.5 Submission pack (`plans/submission-checklist.md`)

- [ ] Public GitHub repo: README, docs/, plans/, fixtures/, no secrets, `.env.example` only, lockfile committed, pinned Supabase package versions.
- [ ] Demo video on HackerSquad: ≤ 2 min, **human speaker**, no AI voiceover, follows `plans/demo-script.md`, shows real runs (not mocked).
- [ ] Builder + track info: track **Indie**; coding agent; model option **Fireworks-hosted open-weight-only**; pinned model `accounts/fireworks/models/glm-5p3-flash`.
- [ ] Private Nexus usage proof: redacted Fireworks/Nexus dashboard screenshot showing models used + usage/spend during the build window; estimated savings; short note connecting Nexus activity to the project (measured vs estimated distinguished; no fabricated usage).
- [ ] Re-read the current hackathon rules page before submitting (deadline Mon 21 Dec, 1:29 PM IST).
- [ ] Submit on time.

### 3.6 Definition of Done sign-off — `plans/evidence/dod-signoff.md`

Table of all 12 PRD §20 items (see Master §12) → evidence link (file/test/report/
screenshot) → ticked. Plus TDD §20 checklist (same items) and the "no verified
identity / no auto-merge / synthetic only / pinned model" guardrail checks.

## 4. Verification & Evidence Gate (G6)

```bash
pnpm typecheck && pnpm test && pnpm e2e && pnpm build
grep -r "sb_secret\|fw_" .next/static || echo "no secrets in client bundle"
grep -r "answer-key" .next/static || echo "answer key not in client bundle"
# Supabase: run advisors (CLI `supabase db advisors` or Dashboard → Advisors)
# Production smoke on Vercel URL (checklist above)
```

Gate criteria (evidence in `plans/evidence/phase-06-gate.md` + `dod-signoff.md`):

- [ ] Security review findings: all resolved or accepted with rationale
- [ ] Supabase advisors clean (or explained)
- [ ] `pnpm build` clean; no secrets / answer key in client bundle
- [ ] Vercel URL live; production smoke checklist all pass; screenshots saved
- [ ] README complete and accurate; submission checklist complete
- [ ] DoD sign-off table fully ticked with evidence links
- [ ] Final status row in `plans/README.md` ticked

## 5. Not in this phase

New features. Anything not traceable to an FR is rejected (scope guard).

## 6. Pitfalls

- Vercel serverless function duration depends on plan/Fluid compute — verify
  the live run duration; if capped, lower per-doc timeout or note fallback
  (Contracts §8 polling path).
- Fixture files must be traced into the `/api/demo-case` bundle (verify on
  production: "Load synthetic demo case" must work there, not just locally).
- Supabase Auth redirect URLs must include the Vercel domain or login loops.
- Vercel env vars are per-environment; set for Production (and Preview if used).
- Never paste real secrets into the README, demo video, screenshots or chat.
