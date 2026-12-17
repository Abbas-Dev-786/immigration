# Phase 6 Gate — Hardening, Deployment & Submission

**Date:** 17 December 2026
**Status:** ◐ in progress — hardening implemented and statically verified; user-run steps (migration 0002, `pnpm bench`, build + bundle greps, Supabase advisors, Vercel deploy + smoke, demo video, Nexus proof, submission) remain.
**Plan:** [`plans/phase-06-hardening-deploy-submission.md`](../phase-06-hardening-deploy-submission.md)

---

## 1. Hardening changes made

| Area | Change | File(s) |
|---|---|---|
| Race guard | Partial unique index: at most one `running` run per case; Postgres `23505` mapped to `RUN_IN_PROGRESS` (409); abandoned runs older than 10 min are expired to `failed` before the in-progress check | `supabase/migrations/0002_single_running_run.sql`, `lib/pipeline/store.ts`, `app/api/cases/[caseId]/process/route.ts` |
| Proxy body limit | `/api` excluded from the `proxy.ts` matcher (every Route Handler verifies the session itself via `getClaims()`), avoiding the proxy's 10 MB request-body buffering limit for multi-file uploads | `proxy.ts` |
| Upload size pre-check | `Content-Length` guard before buffering multipart data (max total = `MAX_FILE_SIZE_MB × MAX_DOCUMENTS_PER_CASE` + 1 MB slack) → 413 `FILE_TOO_LARGE` | `app/api/cases/[caseId]/documents/route.ts` |
| Security headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `poweredByHeader: false` | `next.config.ts` |
| Docs | Security review (findings F1–F4 + checklist), submission checklist, DoD sign-off, README rewrite | `plans/evidence/security-review.md`, `plans/submission-checklist.md`, `plans/evidence/dod-signoff.md`, `README.md` |

## 2. Static verification (sandbox)

| Command | Result |
|---|---|
| `pnpm typecheck` | ✅ exit 0 |
| `pnpm lint` | ✅ 0 errors, 0 warnings |
| `pnpm test` | ✅ **25 files, 175/175** |

## 3. Pending user-run gate (in order)

1. **Apply migration 0002** in the Supabase SQL editor:
   ```sql
   create unique index if not exists processing_runs_one_running_per_case
     on public.processing_runs (case_id)
     where status = 'running';
   ```
2. **Benchmark** (Phase 5 close-out):
   ```bash
   pnpm bench        # → plans/evidence/bench-report.json
   ```
3. **Build + bundle hygiene:**
   ```bash
   pnpm build
   grep -r "sb_secret\|fw_" .next/static || echo "no secrets in client bundle"
   grep -r "answer-key" .next/static || echo "answer key not in client bundle"
   ```
4. **Supabase advisors:** Dashboard → Advisors (or `supabase db advisors`) → resolve/explain any warnings.
5. **Vercel deploy:** import repo; env vars for Production (`FIREWORKS_API_KEY`, `FIREWORKS_MODEL_ID`, `FIREWORKS_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, limits); add the Vercel URL to Supabase Auth Site URL + Redirect URLs; deploy.
6. **Production smoke:** signup → Load synthetic demo case → Run analysis (concurrent) → 8/8 → accept D1↔D2 → reject D1↔D7 → defer D5↔D8 → reload persists → export JSON/MD → delete case.
7. **Submission pack:** record 2-minute video (`plans/demo-script.md`, human speaker), capture private Nexus usage proof, complete `plans/submission-checklist.md`, submit before **Mon 21 Dec 2026, 1:29 PM IST**.
8. **Final re-run after changes:** `pnpm typecheck && pnpm test && pnpm e2e` (E2E must still pass with the proxy matcher change and new headers).

## 4. Deviations / notes

| # | Note | Rationale |
|---|---|---|
| 1 | Security review performed manually against the Phase 6 checklist + Supabase skill security checklist (OWASP skill was not installed in `.agents/skills`) | Equivalent coverage recorded in `plans/evidence/security-review.md` with findings + resolutions |
| 2 | Added migration `0002_single_running_run.sql` (not in the original phase plan) | Fixes the check-then-act race found during the security review (F1) |
| 3 | README benchmark numbers intentionally omitted until `pnpm bench` is run | Honest evidence: no predicted speedups; the report file is the source of truth |
| 4 | DoD sign-off: 10/12 items verified; #10 (benchmark) and #12 (video) pending user runs | Tracked in `plans/evidence/dod-signoff.md` |
