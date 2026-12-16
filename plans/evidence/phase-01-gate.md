# Phase 1 Gate — Foundations: Auth, Data Layer, Cases, Demo Loader

**Date:** 16 December 2026
**Status:** ◐ in progress — static gates green in the build sandbox; live gates must be run from the user's terminal (sandbox has no network and cannot bind ports for `next build` / `next dev`).
**Plan:** [`plans/phase-01-foundations-auth-data.md`](../phase-01-foundations-auth-data.md)

---

## 1. Deliverables (all present)

### Core utilities
- `lib/constants.ts` — app constants, version identifiers, limits, demo fixture manifest
- `lib/errors.ts` — 24-code `ERROR_CATALOG`, `AppError`, `toAppError`, `toErrorBody`
- `lib/env/schema.ts` — Zod server + public env schemas, `parseServerEnv`, `parsePublicEnv`
- `lib/env/server.ts` — `import "server-only"` + cached `getServerEnv()`
- `lib/env/public.ts` — client-safe `getPublicEnv()` (literal `process.env.NEXT_PUBLIC_*` reads)
- `lib/env/index.ts` — client-safe barrel
- `lib/types.ts` — shared DTOs + re-exported DB types
- `lib/supabase/database.types.ts` — typed schema for all 9 tables + 12 enums
- `lib/format.ts` — locale-stable date/count formatters
- `lib/audit.ts` — append-only `appendCaseEvent`
- `lib/api-client.ts` — browser `apiRequest` + typed `ApiClientError`

### Supabase clients & auth
- `lib/supabase/client.ts` — browser client (publishable key)
- `lib/supabase/server.ts` — request-scoped SSR client (`await cookies()`, `getAll`/`setAll` with cache headers handled)
- `lib/supabase/proxy-client.ts` — `NextResponse`-bound client for `proxy.ts` (applies `@supabase/ssr` cache headers + copies cookies on redirects)
- `lib/supabase/admin.ts` — `import "server-only"` + secret-key client
- `lib/supabase/types.ts` — `TypedSupabaseClient` (`SupabaseClient<Database, "public">`)
- `lib/auth.ts` — `getOptionalUser`, `requireUser`, `requirePageUser`, `requireCaseOwner` (all via `getClaims()`)
- `lib/auth/redirect.ts` — `safeRedirectPath` (open-redirect guard)
- `lib/auth/messages.ts` — `mapAuthErrorMessage`
- `proxy.ts` — Next 16 Proxy: session refresh, `/cases*` → `/login?next=`, `/login|/signup` → `/cases`
- `app/(auth)/actions.ts` — `loginAction`, `signupAction`, `signOutAction` server actions
- `app/(auth)/form-state.ts` — `AuthFormState`, `INITIAL_AUTH_STATE`
- `components/auth/{auth-card,login-form,signup-form}.tsx`
- `app/login/page.tsx`, `app/signup/page.tsx`

### App shell & cases UI
- `app/layout.tsx` — metadata, fonts, ThemeProvider, base-ui `Toaster`
- `app/page.tsx` — redirects to `/cases`
- `app/(app)/layout.tsx` — `requirePageUser()` + `AppShell`
- `components/app-shell.tsx` — header, nav, user email, sign-out form, synthetic-data banner
- `app/(app)/cases/page.tsx` — case list + actions
- `app/(app)/cases/[caseId]/page.tsx` — workspace shell (header, status, delete, document rail, placeholder panel)
- `components/cases/{case-list,create-case-dialog,demo-case-button,delete-case-dialog}.tsx`
- `components/workspace/{document-rail,state-badge}.tsx`

### Data layer & validation
- `lib/data/cases.ts`, `lib/data/documents.ts`, `lib/data/runs.ts`, `lib/data/candidates.ts`, `lib/data/storage.ts`
- `lib/validation/files.ts` — magic-byte detection, SHA-256, filename sanitization, batch validation
- `lib/pipeline/demo.ts` — `loadSyntheticDemoCase` (8 fixtures → storage + rows, rollback on failure)

### API routes (`runtime = "nodejs"`)
- `app/api/cases/route.ts` — `GET`, `POST`
- `app/api/cases/[caseId]/route.ts` — `GET`, `DELETE`
- `app/api/cases/[caseId]/documents/route.ts` — `GET`, `POST` (multipart)
- `app/api/cases/[caseId]/documents/[documentId]/route.ts` — `DELETE`
- `app/api/cases/[caseId]/documents/[documentId]/file/route.ts` — `GET` → 302 signed URL
- `app/api/demo-case/route.ts` — `POST`

### Config, tests, scripts
- `next.config.ts` — `serverExternalPackages`, `outputFileTracingIncludes` for demo fixtures
- `vitest.config.ts` + `tests/stubs/server-only.ts`
- `tests/unit/env.test.ts` (9 tests), `tests/unit/file-validation.test.ts` (11 tests), `tests/unit/auth-helpers.test.ts` (6 tests)
- `scripts/check-rls.ts` — two-user RLS isolation probe against the Data API
- `types/server-only.d.ts` — ambient declaration for the `server-only` marker
- `.env.example`, `package.json` scripts (`test`, `test:unit`, `fixtures:generate`)

---

## 2. Static gate results (run in sandbox)

| Command | Result |
|---|---|
| `pnpm typecheck` | ✅ exit 0 — `tsc --noEmit` clean (strict, no `any` introduced) |
| `pnpm test:unit` | ✅ 3 files, **26/26 tests passed** (`env` 9, `file-validation` 11, `auth-helpers` 6) |
| `pnpm lint` | ✅ exit 0 — 0 errors, 0 warnings |

### `pnpm test:unit` output (tail)

```
 Test Files  3 passed (3)
      Tests  26 passed (26)
```

### Live gate results (user terminal)

`pnpm tsx scripts/check-rls.ts` — **PASS** (16 Dec 2026):

```
PASS  A inserts own case (status=201)
PASS  B cannot read A's case (status=200, rows=0)
PASS  B cannot create a case owned by A (status=403)
PASS  A deletes own case (status=204)
RLS_ISOLATION=PASS
```

(First run returned `PGRST205` because the migration had not been applied; after
running `supabase/migrations/0001_init.sql` in the SQL editor the probe passed.)

Still pending from the user terminal: `pnpm build` and the `pnpm dev` smoke checklist below.

### Not runnable in the sandbox (must be run by user)

- `pnpm build` — fails in sandbox for environment reasons only: (a) `next/font/google`
  cannot reach `fonts.googleapis.com` (network blocked); (b) with fonts removed,
  Turbopack's CSS worker cannot bind a local port (`Operation not permitted`).
  Neither is a code issue.
- `pnpm dev` / browser smoke — requires port binding + Supabase network.
- `pnpm tsx scripts/check-rls.ts` — requires network access to the Supabase project.

---

## 3. Pending live gate checklist (user terminal, repo root)

```bash
pnpm build                         # expect: clean production build
pnpm tsx scripts/check-rls.ts      # expect: RLS_ISOLATION=PASS
pnpm dev                           # then manual smoke below
```

Manual smoke:

- [ ] `http://localhost:3000` → redirected to `/login`
- [ ] Sign up with a fresh email → lands on `/cases` (no confirmation step)
- [ ] Create a case "Smoke test" → appears in list → open it
- [ ] Upload `fixtures/synthetic-case/files/D1-passport-extract.pdf` → listed as `Queued`; **Open** shows the PDF via signed URL
- [ ] Upload the same file again → "already been uploaded" rejection toast
- [ ] Back to `/cases` → **Load synthetic demo case** → workspace shows 8 documents (D1–D8)
- [ ] Sign out → `/login`; sign in again → cases still present
- [ ] Delete a case → gone (storage objects removed)
- [ ] Synthetic-data banner visible on every app page
- [ ] `grep -r "sb_secret" .next/static` → empty (no secret in client bundle)

After the checklist passes, tick Phase 1 in `plans/README.md`.

---

## 4. Deviations from the phase document

| # | Deviation | Rationale |
|---|---|---|
| 1 | Sign-out is a Server Action (`signOutAction`) instead of `app/auth/signout/route.ts` | Same behaviour with less surface; `@supabase/ssr` cookie clearing is handled by the framework in Server Actions |
| 2 | `package.json` gained only `test`, `test:unit`, `fixtures:generate` in P1 | `test:integration`, `e2e`, `eval`, `bench` are added in the phases that create those targets (P2–P5) |
| 3 | `server-only` marker: ambient `types/server-only.d.ts` + Vitest alias stub instead of installing the `server-only` npm package | Next.js aliases `server-only` to its own build-time guard; no extra dependency needed; Vitest aliases it to a no-op |
| 4 | Fixed two scaffold files for ESLint (`components/ui/carousel.tsx`, `hooks/use-mobile.ts`) | Pre-existing `react-hooks/set-state-in-effect` errors blocked `pnpm lint`; `use-mobile` now uses `useSyncExternalStore`, carousel notifies initial selection via `requestAnimationFrame` |
| 5 | `lib/env` implemented as a folder (`schema.ts`, `public.ts`, `server.ts`, `index.ts`) | Separates pure/testable schemas from `process.env` access and keeps the client-safe path isolated |
| 6 | DB row/insert/update types are `type` aliases (not interfaces) | Required for supabase-js's `Record<string, unknown>` generic constraint (implicit index signatures) |
| 7 | `scripts/check-rls.ts` leaves two throwaway auth users per run (`rls-check-a-*`, `rls-check-b-*`) | Acceptable for the synthetic demo project; no admin key needed to clean them up |
