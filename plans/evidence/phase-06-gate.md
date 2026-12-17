# Phase 6 Gate — Hardening, Deployment & Submission

**Date:** 17 December 2026
**Status:** ◐ in progress — hardening implemented, static checks and benchmark verified, `0003` applied and advisor rerun shows only the plan-gated Free-plan auth warning; remaining user-run steps: confirm `0002`, build + bundle greps, Vercel deploy + production smoke, demo video, Nexus proof, submission.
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

## 3. User-run gate

### Verified

- [x] **Benchmark** (`pnpm bench`) → `plans/evidence/bench-report.json`: sequential 29,646 ms vs concurrent limit 4 9,995 ms → **2.97×** observed speedup.
- [x] **Supabase advisor run + rerun** (`npx supabase db advisors --remote`, 17 Dec 2026) → initial **3 WARN / 0 ERROR**, then after `0003` only `auth_leaked_password_protection` (Free plan, accepted risk; see §5).
- [x] **RLS hardening migration** `0003_harden_rls_auto_enable.sql` applied; both `rls_auto_enable` warnings cleared.

### Pending (in order)

1. **Confirm migration 0002** is applied in the Supabase SQL editor (or run it if not):
   ```sql
   -- 0002_single_running_run.sql
   create unique index if not exists processing_runs_one_running_per_case
     on public.processing_runs (case_id)
     where status = 'running';
   ```
   `0003_harden_rls_auto_enable.sql` is applied and verified by the advisor rerun.
2. **Build + bundle hygiene:**
   ```bash
   pnpm build
   grep -r "sb_secret\|fw_" .next/static || echo "no secrets in client bundle"
   grep -r "answer-key" .next/static || echo "answer key not in client bundle"
   ```
3. **Vercel deploy:** import repo; env vars for Production (`FIREWORKS_API_KEY`, `FIREWORKS_MODEL_ID`, `FIREWORKS_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, limits); add the Vercel URL to Supabase Auth Site URL + Redirect URLs; deploy.
4. **Production smoke:** signup → Load synthetic demo case → Run analysis (concurrent) → 8/8 → accept D1↔D2 → reject D1↔D7 → defer D5↔D8 → reload persists → export JSON/MD → delete case.
5. **Submission pack:** record 2-minute video (`plans/demo-script.md`, human speaker), capture private Nexus usage proof, complete `plans/submission-checklist.md`, submit before **Mon 21 Dec 2026, 1:29 PM IST**.
6. **Final re-run after changes:** `pnpm typecheck && pnpm test && pnpm e2e` (E2E must still pass with the proxy matcher change and new headers).

## 4. Deviations / notes

| # | Note | Rationale |
|---|---|---|
| 1 | Security review performed manually against the Phase 6 checklist + Supabase skill security checklist (OWASP skill was not installed in `.agents/skills`) | Equivalent coverage recorded in `plans/evidence/security-review.md` with findings + resolutions |
| 2 | Added migration `0002_single_running_run.sql` (not in the original phase plan) | Fixes the check-then-act race found during the security review (F1) |
| 3 | README benchmark numbers populated from `pnpm bench` evidence | Honest evidence: report file is the source of truth (sequential 29,646 ms → concurrent 9,995 ms, 2.97×) |
| 4 | DoD sign-off: 11/12 items verified; only #12 (demo video) remains | Tracked in `plans/evidence/dod-signoff.md` |


---

## 5. Supabase advisors (live, 17 Dec 2026)

Initial run (17 Dec 2026): `npx supabase db advisors --remote` → 3 WARN, 0 ERROR:
1–2. `anon_security_definer_function_executable` + `authenticated_security_definer_function_executable`
     on `public.rls_auto_enable()` — Supabase's opt-in automatic-RLS event-trigger helper
     (not created by our migrations; exposed via `/rest/v1/rpc/rls_auto_enable`).
     **Remediation:** `supabase/migrations/0003_harden_rls_auto_enable.sql` —
     `revoke execute on function public.rls_auto_enable() from public, anon, authenticated;`
     (conditional; event trigger keeps working).
3. `auth_leaked_password_protection` — Auth HIBP check disabled.
     **Remediation:** Authentication → Sign In / Providers → Email → *Prevent use of
     leaked passwords* (requires Pro plan or above; on Free the switch is plan-gated →
     accepted risk for the synthetic demo, documented in `security-review.md` §7).

**Rerun (17 Dec 2026, after `0003`):** only `auth_leaked_password_protection` remains.
Project plan: **Free** → leaked-password protection is plan-gated; accepted risk documented
in `security-review.md` §7 (synthetic data only, ≥ 8-char password policy enforced).
Both `rls_auto_enable` warnings are cleared.
