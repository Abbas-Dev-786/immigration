# Client Document Desk Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Deliver the first production-shaped vertical slice of a consultant document desk: checklist creation, secure client upload links, mobile uploads, and consultant review.

**Architecture:** Extend the existing Next.js 16 / Supabase application rather than replacing it. Add client, checklist, and expiring-link tables; keep all privileged writes behind server-only route handlers; preserve the existing evidence/review/audit engine as a secondary capability. New cases snapshot a starter checklist into per-case rows so templates can evolve without mutating active cases.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Supabase Postgres/Auth/Storage, Zod 4, Vitest, Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-client-document-desk.md`

## Global Constraints

- Synthetic/demo banner remains until a real privacy and retention program is shipped.
- No eligibility, approval, legal-advice, fraud-coaching, or automatic-submission features.
- Checklist starter templates must state that the consultant must verify current requirements.
- Upload tokens: at least 32 random bytes, base64url encoded; only SHA-256 hashes persisted.
- Public portal pages must never expose storage paths, file hashes, owner ids, or other cases.
- Uploads continue to use magic-byte type detection and SHA-256 duplicate detection.
- Existing reconciliation, cross-examination, proof-pack, and review behaviour must remain green.
- No production code before a failing test.

## Review Focus

- Expired or revoked upload tokens must not reveal case data or accept uploads.
- A token for one case must never attach an upload to a checklist item from another case.
- A duplicate file upload must not create a second document or reset an approved item.
- A client can re-upload to a received or approved item; the item must return to `received` for review.
- Deleting the last document for an item must return it to `missing`.

---

## Phase 1 — Foundation and data model

### Task 1: Add checklist, client, and upload-link schema

**Files:**
- Create: `supabase/migrations/0005_client_document_desk.sql`
- Modify: `lib/supabase/database.types.ts`
- Modify: `lib/types.ts`
- Test: `tests/unit/checklists.test.ts`, `tests/unit/portal-token.test.ts`

**Interfaces:**
- Produces: `ChecklistStatus`, `DocumentUploadSource`, `ClientRow`, `ChecklistItemRow`, `UploadLinkRow`, and database table generics.
- Produces: `summarizeChecklist(items: readonly ChecklistItemRow[]): ChecklistProgress`.
- Produces: `generatePortalToken(): string`, `hashPortalToken(token: string): string`, `isUploadLinkUsable(link: Pick<UploadLinkRow, "expires_at" | "revoked_at">, now?: Date): boolean`.

- [x] **Step 1:** Write failing unit tests for checklist progress and token generation/hash/expiry.
- [x] **Step 2:** Run the focused tests and verify the missing-module failure.
- [x] **Step 3:** Add migration `0005`, update hand-maintained database types, and add pure checklist/token modules.
- [x] **Step 4:** Re-run focused tests and the existing unit suite.

### Task 2: Add starter checklist templates and data-access modules

**Files:**
- Create: `lib/checklists/templates.ts`
- Create: `lib/data/clients.ts`
- Create: `lib/data/checklists.ts`
- Create: `lib/data/upload-links.ts`
- Test: `tests/unit/checklists.test.ts`

**Interfaces:**
- Produces: `CHECKLIST_TEMPLATES`, `DEFAULT_CHECKLIST_TEMPLATE_KEY`, `getChecklistTemplate(key)`.
- Produces: `createClient`, `getClientById`, `listChecklistItems`, `insertChecklistItem`, `insertChecklistItems`, `updateChecklistItem`, `recalculateChecklistItemStatus`, `revokeActiveUploadLinks`, `createUploadLink`, `getActiveUploadLink`, `touchUploadLink`.

- [x] **Step 1:** Extend tests with template validation and starter-copy safety assertions.
- [x] **Step 2:** Implement templates and Supabase data-access functions.
- [x] **Step 3:** Run focused tests.

## Phase 2 — Consultant workflow APIs and UI

### Task 3: Case creation with client and checklist snapshot

**Files:**
- Modify: `app/api/cases/route.ts`
- Modify: `lib/data/cases.ts`
- Modify: `components/cases/create-case-dialog.tsx`
- Modify: `tests/unit/*` fixtures for new `CaseRow` fields.
- Test: `tests/integration/client-document-desk-routes.test.ts`

**Interfaces:**
- `POST /api/cases` accepts optional `client_name`, `client_email`, `client_phone`, `template_key`.
- Case creation inserts client when supplied, inserts case with `client_id` and `template_key`, and snapshots template items.

- [x] **Step 1:** Write failing route test for case creation with client/template.
- [x] **Step 2:** Implement creation flow and update dialog fields.
- [x] **Step 3:** Verify route test and existing type fixtures.

### Task 4: Checklist and portal-link endpoints

**Files:**
- Create: `app/api/cases/[caseId]/checklist/route.ts`
- Create: `app/api/cases/[caseId]/checklist/[itemId]/route.ts`
- Create: `app/api/cases/[caseId]/portal-link/route.ts`
- Modify: `lib/audit.ts`
- Test: `tests/integration/client-document-desk-routes.test.ts`

**Interfaces:**
- `POST /api/cases/[caseId]/checklist` adds an item.
- `PATCH /api/cases/[caseId]/checklist/[itemId]` performs `approve` or `reopen`.
- `POST /api/cases/[caseId]/portal-link` revokes prior active links, stores a new hash, and returns `{ path, expiresAt }`.

- [x] **Step 1:** Write failing tests for owner-only access, approval guard, and link hash-only persistence.
- [x] **Step 2:** Implement routes and audit events.
- [x] **Step 3:** Run focused route tests.

### Task 5: Consultant checklist panel

**Files:**
- Create: `components/checklists/checklist-panel.tsx`
- Modify: `components/workspace/case-cockpit.tsx`
- Modify: `app/(app)/cases/[caseId]/page.tsx`
- Modify: `components/workspace/audit-timeline.tsx`
- Test: `tests/unit/checklist-panel.test.tsx`

**Interfaces:**
- `ChecklistPanel` displays client, progress, per-item documents/status, create-link action, add-item form, approve/reopen actions.
- `CaseCockpit` accepts optional `client` and `checklistItems`.

- [x] **Step 1:** Write failing component test for progress, link generation, and approve action.
- [x] **Step 2:** Implement panel and integrate it without changing the legacy demo layout when no checklist exists.
- [x] **Step 3:** Run component tests.

## Phase 3 — Public client upload portal

### Task 6: Public upload route and page

**Files:**
- Create: `app/upload/[token]/page.tsx`
- Create: `components/portal/client-upload-portal.tsx`
- Create: `app/api/upload/[token]/documents/route.ts`
- Modify: `app/api/cases/[caseId]/documents/[documentId]/route.ts` to recalculate checklist status on delete.
- Test: `tests/unit/client-upload-portal.test.tsx`, `tests/integration/portal-upload.test.ts`

**Interfaces:**
- `GET /upload/[token]` renders only active-link case metadata and safe checklist/document summaries.
- `POST /api/upload/[token]/documents` validates token, case/item ownership, file magic bytes, size, count, duplicates; stores private original; sets item to `received`; appends audit event.

- [x] **Step 1:** Write failing tests for expired-link rejection, cross-case item rejection, duplicate upload handling, and successful upload status transition.
- [x] **Step 2:** Implement the public portal and upload route.
- [x] **Step 3:** Run focused tests.

## Phase 4 — File preparation engine

- [x] Add `document_versions` and deterministic naming conventions.
- [x] Compress images and PDFs to configurable limits while preserving originals.
- [x] Split and merge PDFs for checklist items that require a single package.
- [x] Add manifest download with source → derived version traceability.
- [x] Test corrupt PDFs, encrypted PDFs, oversized images, and repeated normalization.

## Phase 5 — Packet QA and evidence checks

- [x] Run extraction on client uploads and map facts to checklist/document types.
- [x] Add deterministic findings: mismatched names, DOB/date conflicts, expired passport, stale financial document, missing signature/page, wrong document type.
- [x] Add source-linked findings UI and consultant resolution states.
- [x] Add QA report export; never call it approval readiness or legal sufficiency.
- [x] Add fixture-based evaluation for precision and recall of findings.

## Phase 6 — Reminders, billing, and pilot hardening

- [x] Add email reminders and one-click WhatsApp message links (provider drafts/deep links; automatic delivery needs provider credentials).
- [ ] Evaluate official WhatsApp Business Cloud API after paying pilots — requires a Meta Business account and approved templates.
- [x] Add `MAX_ACTIVE_CASES` plan cap (billing provider integration remains pending Stripe/Razorpay credentials).
- [x] Add recursive retention/deletion cleanup for originals + derived versions, existing audit/case exports, and an in-process public-upload rate limiter (distributed abuse monitoring can replace the limiter later).
- [ ] Pilot with 3–5 agencies; measure time-to-complete-packet and follow-ups avoided — business validation step, not a code deliverable.

---

## Execution Ledger

- Branch: `feat/client-document-desk`
- Spec: `docs/superpowers/specs/2026-12-20-client-document-desk.md`
- Active slice: Tasks 1–6 (Phases 1–3)
