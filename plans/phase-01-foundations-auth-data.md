# Phase 1 — Foundations: Auth, Data Layer, Cases, Demo Loader

**Status:** ☐ pending
**Est. effort:** 3–4 h
**Depends on:** Phase 0 (done)
**Skills to load first:** `supabase`, `shadcn`, `vercel-react-best-practices`, `vitest`
**Requirements covered:** FR-01 (case creation), FR-02 (upload constraints, partial), FR-11 (document states, partial), TDD §4 (trust boundaries), §6 (data model access), §12 (API), §14 (security hackathon mode)

---

## 1. Goal

A signed-in user can sign up / log in, create / list / delete their own
synthetic case, upload TXT/PDF/PNG/JPG documents, open a document via a signed
URL, and load the 8-document synthetic demo packet into their own workspace.
All reads are RLS-scoped; all privileged writes go through the server-only
secret-key client after `getClaims()` verification.

## 2. Prerequisites (user actions)

1. Install dependencies (run from repo root; exact versions for Supabase
   packages per the skill's "pin versions + commit lockfile" rule):

   ```bash
   pnpm add --save-exact @supabase/supabase-js @supabase/ssr
   pnpm add zod p-limit @xyflow/react pdfjs-dist @napi-rs/canvas sharp jalaali-js
   pnpm add -D tsx vitest @playwright/test
   ```

   `pnpm-workspace.yaml` already has `allowBuilds: sharp: true`.
2. Confirm `supabase/migrations/0001_init.sql` ran cleanly (tables, enums,
   RLS policies, `documents` bucket).
3. Supabase Auth: Email provider enabled, **Confirm email OFF**, Site URL
   `http://localhost:3000`.
4. `.env` has `FIREWORKS_*`, `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`.
5. Before writing code, read the local Next 16 guides the scaffold's `AGENTS.md`
   points to: `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`,
   `15-route-handlers.md`, `03-api-reference/04-functions/cookies.md`,
   `03-api-reference/03-file-conventions/proxy.md`.

## 3. Deliverables

### 3.1 Core utilities

| File | Contents |
|---|---|
| `lib/env.ts` | `getServerEnv()` (Zod, cached) + `getPublicEnv()` per Contracts §2; refuses `FIREWORKS_MODEL_ID="auto"`; refuses `SUPABASE_SECRET_KEY` starting with `NEXT_PUBLIC_` |
| `lib/constants.ts` | version constants, limits, bucket name, supported MIME list (Contracts §2) |
| `lib/types.ts` | DB row types (cases, documents, processing_runs, person_mentions, attribute_facts, candidate_matches, match_evidence, review_events, case_events) + enum unions |
| `lib/errors.ts` | `AppError(code, message, status, retryable?, details?)`; `toErrorResponse(error)` → `{ error: { code, message, details } }`; `classifyUnknown(error)`; code → HTTP status + user-facing message map (Contracts §11) |
| `lib/audit.ts` | `appendCaseEvent(admin, { caseId, eventType, actorId?, payload? })` |

### 3.2 Supabase clients & auth helpers

| File | Contents |
|---|---|
| `lib/supabase/client.ts` | `createBrowserClient` with public env (client components only) |
| `lib/supabase/server.ts` | `createServerClient` with `await cookies()` + `getAll`/`setAll` (try/catch on `set` from Server Components) |
| `lib/supabase/proxy-client.ts` | `createProxyClient(request)` returning `{ supabase, response }` where `setAll` writes cookies onto `NextResponse` |
| `lib/supabase/admin.ts` | `import "server-only"`; `createAdminClient()` with `SUPABASE_SECRET_KEY`, `auth: { persistSession: false, autoRefreshToken: false }` |
| `lib/auth.ts` | `requireUser()` via `supabase.auth.getClaims()` (not `getSession`) → `{ userId, email }`; `requireCaseOwner(caseId)` using SSR client (RLS) → case or 404 |
| `proxy.ts` (root) | `export function proxy(request: NextRequest)` per Next 16 doc; `getClaims()`; `/cases*` unauthenticated → `/login?next=`; `/login|/signup` authenticated → `/cases`; `config.matcher` excludes `_next/static`, `_next/image`, `favicon.ico`, `*.png|jpg|svg|ico` |

### 3.3 Auth UI & actions

- `app/(auth)/actions.ts` (`"use server"`): `login(prevState, formData)`,
  `signup(prevState, formData)` — Zod-validate email/password (min 8), call
  `supabase.auth.signInWithPassword` / `signUp`, map Supabase errors to friendly
  messages, `redirect(next ?? "/cases")` on success.
- `app/login/page.tsx`, `app/signup/page.tsx` — server components rendering
  `components/auth/login-form.tsx` / `signup-form.tsx` (client, `useActionState`,
  pending state, `aria-live` error region, `autoComplete` attributes, links
  between the two pages).
- `app/auth/signout/route.ts` — `POST`: SSR client `signOut()` → redirect `/login`.
- `app/page.tsx` — redirect to `/cases` (proxy sends guests to `/login`).

### 3.4 App shell

- `app/layout.tsx` — keep existing fonts/ThemeProvider; add `Toaster` from
  `components/ui/toast.tsx` (base-ui toast manager — **not** sonner).
- `app/(app)/layout.tsx` — server component: `requireUser()`; renders
  `components/app-shell.tsx` (top bar: brand "IdentityGraph", nav Cases,
  user email, sign-out form button; persistent synthetic-data banner:
  **"Synthetic data demo — do not upload real client records"**).
- `app/(app)/cases/page.tsx` — server component: list cases via SSR client;
  renders case cards/table + `CreateCaseDialog`, `DemoCaseButton`.
- `app/(app)/cases/[caseId]/page.tsx` — P1 shell: `requireCaseOwner`, header
  (title, status badge, synthetic badge, delete dialog), documents list with
  status badges + upload control, placeholder workspace panel (filled in P4).

### 3.5 Data layer (`lib/data/`)

| File | Functions (all take the appropriate client) |
|---|---|
| `cases.ts` | `listCases(supabase)`, `getCase(supabase, id)`, `createCase(admin, { ownerId, title, description })`, `updateCaseStatus(admin, id, status)`, `deleteCase(supabase, id)` (RLS delete; storage objects removed first via admin) |
| `documents.ts` | `listDocuments(supabase, caseId)`, `insertDocument(admin, row)`, `deleteDocument(admin, id)`, `getDocument(supabase, caseId, id)`, `updateDocumentStatus(admin, id, patch)` |
| `storage.ts` | `documentStoragePath(ownerId, caseId, documentId, ext)` → `${ownerId}/${caseId}/${documentId}.${ext}`; `uploadDocumentObject(admin, path, buffer, mime)`; `createSignedUrl(admin, path, 60)`; `removeCaseObjects(admin, ownerId, caseId)`; `removeDocumentObject(admin, path)` |
| `audit.ts` | (see `lib/audit.ts`) |

### 3.6 Validation & file helpers (P1 subset of P2)

- `lib/validation/files.ts`: `detectFileType(buffer)` (magic bytes per Contracts
  §9), `sha256Hex(buffer)`, `extensionForType(type)`, `validateUploadBatch({
  existingCount, files, maxDocs, maxFileSizeMb })` → accepted + rejected (per-file
  `UNSUPPORTED_FILE_TYPE` / `FILE_TOO_LARGE` / `TOO_MANY_DOCUMENTS`).

### 3.7 API routes

Per Contracts §10:

- `app/api/cases/route.ts` — `POST` (Zod body, create case, `case_events`
  `case_created`, 201) / `GET` (list).
- `app/api/cases/[caseId]/route.ts` — `GET` summary (case, documents, latest run,
  counts) / `DELETE` (remove storage objects, delete case via SSR client; 204).
  Dynamic params: `ctx: RouteContext<'/api/cases/[caseId]'>`, `await ctx.params`.
- `app/api/cases/[caseId]/documents/route.ts` — `POST` multipart: per file
  detect type + size + sha256; reject duplicates already in case with 409
  `DUPLICATE_DOCUMENT` details; upload to storage; insert row (`queued`);
  `case_events` `document_uploaded`; returns `{ documents, rejected }`.
  `GET` list.
- `app/api/cases/[caseId]/documents/[documentId]/route.ts` — `DELETE` (only if
  document has no completed extraction; removes storage object + row).
- `app/api/cases/[caseId]/documents/[documentId]/file/route.ts` — `GET` →
  302 redirect to 60-second signed URL (owner only).
- `app/api/demo-case/route.ts` — `POST`: `loadSyntheticDemoCase(admin, userId)`
  from `lib/pipeline/demo.ts`: insert case (`Synthetic Demo Case — Maryam
  Rahimi`, `is_synthetic: true`), read the 8 files from
  `fixtures/synthetic-case/files/` (`fs/promises`, `path.join(process.cwd(), …)`),
  compute sha256 + mime + page count placeholder, upload to storage, insert
  documents, `case_events`, return `{ caseId }`.
  **`next.config.ts`:** add `outputFileTracingIncludes` so the fixtures folder is
  bundled on Vercel for `/api/demo-case` (e.g. `{ "/api/demo-case":
  ["./fixtures/synthetic-case/files/**/*"] }`), plus
  `serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "sharp"]`.

### 3.8 Cases UI components (`components/cases/`)

- `create-case-dialog.tsx` — title (required, 1–200) + description; calls
  `POST /api/cases`; `router.push('/cases/' + id)`.
- `demo-case-button.tsx` — "Load synthetic demo case" → `POST /api/demo-case` →
  navigate to workspace; disabled + spinner while loading; toast on error.
- `case-list.tsx` — cards/rows: title, status badge, document count, created date,
  open + delete (confirm dialog `alert-dialog`).
- `delete-case-dialog.tsx`.
- Follow base-ui conventions: read existing `components/ui/*` before use (base-ui
  uses `render` props; `Dialog`, `AlertDialog`, `Button`, `Input`, `Label`,
  `Textarea`, `Badge`, `Card`, `Alert`, `Tabs` already exist in `components/ui/`).

### 3.9 Test setup

- `vitest.config.ts` — `environment: "node"`, `resolve.alias { "@": root }`,
  `include: ["tests/**/*.test.ts"]`.
- `tests/unit/env.test.ts` — valid env parses; `FIREWORKS_MODEL_ID=auto` rejected;
  defaults applied for limits.
- `tests/unit/file-validation.test.ts` — magic-byte detection for the 4 fixture
  types + reject random bytes; size/count limits; sha256 stability.
- `scripts/check-rls.ts` — creates two users through the Supabase auth REST API
  with the publishable key, signs in, inserts a case as user A via REST, tries to
  read it as user B, asserts empty; prints `RLS_ISOLATION=PASS`.
- `package.json` scripts: `test`, `test:unit`, `test:integration`, `e2e`,
  `eval`, `bench`, `fixtures:generate` (Contracts §14).

## 4. Implementation order

1. `lib/env.ts`, `lib/constants.ts`, `lib/errors.ts`, `lib/types.ts` + env tests.
2. Supabase clients (`client`, `server`, `proxy-client`, `admin`), `lib/auth.ts`.
3. `proxy.ts`; auth actions + login/signup pages + signout route; `/` redirect.
4. App shell + synthetic banner; `Toaster`.
5. Data layer (`cases`, `documents`, `storage`, `audit`) + `lib/validation/files.ts`.
6. API routes: cases → documents → file → demo-case; `next.config.ts` updates.
7. Cases UI + P1 workspace shell (document list + upload).
8. `vitest.config.ts`, unit tests, `scripts/check-rls.ts`, scripts.
9. Run the gate; write `plans/evidence/phase-01-gate.md`.

## 5. Verification & Evidence Gate (G1)

Run (user terminal, repo root) and capture output:

```bash
pnpm typecheck                     # → 0 errors
pnpm test:unit                     # env + file-validation tests pass
pnpm build                         # production build succeeds
pnpm tsx scripts/check-rls.ts      # prints RLS_ISOLATION=PASS
pnpm dev                           # manual smoke below
```

Manual smoke (record result in gate file):

1. Open `http://localhost:3000` → redirected to `/login`.
2. Sign up with a fresh email → lands on `/cases` (no email confirmation step).
3. Create a case "Smoke test" → appears in list; open it.
4. Upload `fixtures/synthetic-case/files/D1-passport-extract.pdf` → listed with
   `queued` status; click file → PDF opens via signed URL.
5. Upload the same file again → clear duplicate message.
6. Back to `/cases` → **Load synthetic demo case** → workspace shows 8 documents
   (D1–D8) with filenames, types, status badges.
7. Sign out → `/login`; sign in again → case still present.
8. Delete the smoke case → gone; storage objects removed.

Evidence artifact: `plans/evidence/phase-01-gate.md` containing command outputs
(trimmed), smoke checklist with pass/fail, and deviations.

## 6. Exit checklist

- [ ] `pnpm typecheck` clean; `pnpm test:unit` green; `pnpm build` succeeds
- [ ] `proxy.ts` redirects guests from `/cases` and signed-in users from `/login`
- [ ] Login / signup / signout work end to end with Supabase email+password
- [ ] Case CRUD works for owner only; second user sees nothing (RLS check PASS)
- [ ] Upload validates magic bytes + size + count + duplicate; file opens via signed URL
- [ ] Demo loader creates a case with all 8 fixture documents
- [ ] Synthetic-data banner visible on every `(app)` page
- [ ] `admin.ts` is `server-only`; no secret appears in any client bundle (`grep -r "sb_secret" .next/static` → empty)
- [ ] Gate file written; status in `plans/README.md` ticked

## 7. Not in this phase

Processing/extraction (P2), normalization/scoring (P3), graph/evidence panel/
review actions (P4), eval/benchmark (P5), deployment (P6).

## 8. Pitfalls (from skills & scaffold inspection)

- Next 16: `proxy.ts` (not `middleware.ts`), `export function proxy`, dynamic
  route params are `await ctx.params`, `cookies()` is async (local docs above).
- Base-ui/shadcn v4: components use `render` props and `@base-ui/react`
  primitives — inspect `components/ui/*` before composing; `cn` is imported from
  `"cn"` (via `@/lib/utils`).
- Service-role admin client bypasses RLS — **always** `requireUser()` +
  ownership check before using it; never import it into client components.
- Keep storage path prefix = `owner_id` so the storage read policy matches.
- `import "server-only"` at the top of `admin.ts` turns accidental client imports
  into build errors.
- Don't log document text, tokens, or secrets; `console.error` only error codes
  and ids.
