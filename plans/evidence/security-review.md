# Phase 6 — Security Review

**Date:** 17 December 2026
**Scope:** IdentityGraph hackathon MVP (Next.js 16 app, Supabase Postgres/Auth/Storage, Fireworks Nexus inference)
**Method:** manual review against the Phase 6 checklist + Supabase skill security checklist + OWASP-style threat pass (BOLA/IDOR, auth/session, secrets, uploads, injection, SSRF, abuse/cost, logging, data handling, headers, RLS). Sandbox cannot reach the live project, so Supabase advisor output and built-bundle greps remain user-run (see §4).

**Threat model in one line:** the app handles synthetic data only; the realistic adversaries for the demo are an unauthenticated visitor, a signed-in user trying to read/modify another user's case, a malicious uploader, and cost abuse via repeated model runs.

---

## 1. Access control (BOLA / IDOR)

| Check | Result | Evidence |
|---|---|---|
| Every Route Handler authenticates the caller | PASS | `requireUser()` / `requireCaseOwner()` in all 17 route handlers (`app/api/**`) |
| Foreign resources return 404, not 403 | PASS | `requireCaseOwner` loads the case through the RLS-scoped SSR client; RLS hides foreign rows → `NOT_FOUND` |
| Candidate review/explain verify ownership | PASS | Route loads the candidate through the RLS-scoped client (`candidate_matches_select_own`); hidden → 404; admin write happens only afterwards |
| Run detail scoped to the case | PASS | `.eq("case_id", caseId).eq("id", runId)` on the RLS-scoped client |
| Admin (secret-key) client only after verification | PASS | `createAdminClient()` is `import "server-only"`; every call site is preceded by `requireUser` / `requireCaseOwner` / RLS visibility check |
| RLS enabled on all public tables | PASS | `0001_init.sql`: 9 tables `enable row level security`; SELECT policies with `owner_id = (select auth.uid())` or ownership EXISTS chains |
| Append-only review trail | PASS | `review_events` has only a SELECT policy — no UPDATE/DELETE policy for `authenticated` |
| Explicit Data API grants (least privilege) | PASS | `revoke all … from anon`; `grant select` to `authenticated`; CRUD on `cases` only; `service_role` used server-side |
| Storage isolation | PASS | Private `documents` bucket; objects under `<owner_id>/<case_id>/…`; SELECT policy requires `(storage.foldername(name))[1] = auth.uid()`; uploads and signed URLs are server-side only |

## 2. Authentication & session

| Check | Result | Evidence |
|---|---|---|
| Identity from verified JWT claims | PASS | `supabase.auth.getClaims()` in `lib/auth.ts` (never `getSession()`, never `user_metadata` for authorization) |
| Route protection | PASS | `proxy.ts` redirects unauthenticated `/cases*` → `/login?next=…`, authenticated `/login|/signup` → `/cases` |
| Safe post-login redirect | PASS | `safeRedirectPath` rejects protocol-relative, absolute, backslash and auth-page targets (`tests/unit/auth-helpers.test.ts`) |
| Credential validation | PASS | Zod schemas in `app/(auth)/actions.ts` (email format, password 8–200) |
| Sign-out clears session | PASS | `signOutAction` calls `supabase.auth.signOut()` then redirects |
| CSRF | PASS (framework) | Server Actions are POST-only with Next's origin checks; Route Handlers accept JSON/multipart and rely on cookie auth (`SameSite=Lax` from `@supabase/ssr`) |

## 3. Uploads, injection, SSRF, logging, data handling

| Check | Result | Evidence |
|---|---|---|
| File type by magic bytes, not extension | PASS | `detectFileType` (PDF/PNG/JPEG signatures; UTF-8 text without NUL); ZIP/executables rejected (`UNSUPPORTED_FILE_TYPE`) |
| Size / count / page limits | PASS | `MAX_FILE_SIZE_MB` (10), `MAX_DOCUMENTS_PER_CASE` (12), `MAX_PAGES_PER_DOCUMENT` (3) enforced at upload and ingestion |
| Duplicate detection | PASS | SHA-256 per file; duplicate within a case rejected with 409 + existing document id |
| Filenames sanitized | PASS | `sanitizeFilename` strips path components and control characters; storage path is server-generated UUIDs only |
| Uploaded content never executed | PASS | PDFs parsed by `pdfjs-dist` (data only); images decoded by `sharp`; text read as UTF-8; no shell, no eval |
| XSS | PASS | React text rendering only; no `dangerouslySetInnerHTML`; model output rendered as plain text |
| SQL injection | PASS | Supabase query builder (parameterized) everywhere; no string-built SQL |
| SSRF | PASS | No user-supplied URLs are fetched; Fireworks base URL comes from env; storage paths are server-constructed |
| Signed URLs | PASS | 60-second TTL, minted only after ownership check |
| Logging hygiene | PASS | Logs contain document/candidate IDs, error codes, Zod issue paths and model call reasons only — never document text, prompts, tokens or secrets |
| Synthetic-only handling | PASS | Visible banner on every app page; `cases.is_synthetic` CHECK constraint; delete-case removes storage objects + cascades DB rows |
| Answer key never in runtime | PASS | `fixtures/answer-key.json` is read only by `scripts/eval.ts`, `scripts/bench.ts` (not imported) and tests; grep of `.next/static` pending user run |

## 4. Findings fixed in Phase 6

| # | Severity | Finding | Resolution |
|---|---|---|---|
| F1 | Medium | **Run-start race (check-then-act):** two concurrent `POST /process` requests could both pass the `RUN_IN_PROGRESS` check and start duplicate runs (token spend). | Partial unique index `processing_runs_one_running_per_case` on `(case_id) WHERE status = 'running'` (`supabase/migrations/0002_single_running_run.sql`); `createRun` maps Postgres `23505` → `RUN_IN_PROGRESS` (409); abandoned runs older than 10 min are expired to `failed` before the check. |
| F2 | Medium | **Proxy body buffering limit:** Next 16's proxy buffers request bodies (default 10 MB). Multi-file uploads (up to 12 × 10 MB) could be truncated or rejected before reaching the handler. | `/api` routes are excluded from the `proxy.ts` matcher (every Route Handler verifies the session itself with `getClaims()`); upload route adds a `Content-Length` guard (max total = `MAX_FILE_SIZE_MB × MAX_DOCUMENTS_PER_CASE` + 1 MB slack) before buffering multipart data. |
| F3 | Low | Missing HTTP security headers. | `next.config.ts`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `poweredByHeader: false`. |
| F4 | Info | `Content-Length` is absent on chunked uploads → pre-parse guard skipped. | Accepted for the MVP: per-file size, document-count and magic-byte validation still run after parsing. |

## 5. Abuse / cost controls

- `RUN_IN_PROGRESS` guard + unique index (F1) — one run per case at a time.
- `MAX_*` env limits, `MAX_PAIRS_PER_CASE=200`, `max_tokens` 4096 (retry 8192), explanation `max_tokens` 1024, `EXPLANATION_CONCURRENCY=3`, retries bounded by `MODEL_MAX_RETRIES`.
- Model ID must be a pinned ID — `parseServerEnv` rejects `auto` (no router, no closed-model fallback).
- All model output is untrusted: Zod validation, citation grounding, no execution.

## 6. Pending user-run verification

- [x] `supabase/migrations/0002_single_running_run.sql` applied (user-confirmed).
- [x] Supabase advisor run captured (17 Dec 2026): initial 3 WARN / 0 ERROR; rerun after `0003` shows only the plan-gated `auth_leaked_password_protection` warning (Free plan — accepted risk, see §7).
- [x] `0003_harden_rls_auto_enable.sql` applied; `rls_auto_enable` warnings cleared.
- [x] `pnpm build` then: `grep -r "sb_secret\|fw_" .next/static` → empty (user-confirmed).
- [x] `grep -r "answer-key" .next/static` → empty (user-confirmed).
- [x] `.env` is ignored/untracked; `.env.example` is committed and contains placeholders only.


---

## 7. Supabase advisors (live, 17 Dec 2026)

`npx supabase db advisors --remote` returned three WARN items; no ERROR items.

| Lint | What it is | Resolution |
|---|---|---|
| `anon_security_definer_function_executable` + `authenticated_security_definer_function_executable` — `public.rls_auto_enable()` | Supabase's optional **automatic RLS** helper (event trigger `ensure_rls`) that was enabled at project creation. It is a `SECURITY DEFINER` event-trigger function in the exposed `public` schema, so PostgREST exposes `/rest/v1/rpc/rls_auto_enable` to `anon`/`authenticated`. Not created by our migrations. | `supabase/migrations/0003_harden_rls_auto_enable.sql`: `revoke execute on function public.rls_auto_enable() from public, anon, authenticated` (conditional on the function existing). Event-trigger invocation is unaffected, so auto-RLS for future public tables keeps working; the RPC endpoint is no longer callable by API roles. |
| `auth_leaked_password_protection` | Supabase Auth's HaveIBeenPwned check (`password_hibp_enabled`) is off. | If the project is on **Pro or above**: Authentication → Sign In / Providers → Email → enable **"Prevent use of leaked passwords"** → Save (or Management API `PATCH /v1/projects/{ref}/config/auth` with `{"password_hibp_enabled": true}`), then rerun the advisor. On the **Free plan** the switch is plan-gated and cannot be enabled: accepted risk for this synthetic-data demo — the app still enforces ≥ 8-char passwords and the project contains no real client data. Record the plan choice in the gate file. |

**Rerun (17 Dec 2026, after `0003`):** `npx supabase db advisors --remote` returned only `auth_leaked_password_protection` — both `rls_auto_enable` warnings are cleared. The project is on the **Free plan**, where leaked-password protection is plan-gated. Accepted risk for this synthetic-data hackathon MVP: the app still enforces 8+ character passwords and stores no real client data. Revisit if the project moves to Pro or handles real data.
