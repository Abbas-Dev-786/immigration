# Phase 7 — Client Document Desk vertical slice gate

**Date:** 2026-12-20  
**Branch:** `feat/client-document-desk`  
**Plan:** `docs/superpowers/plans/2026-12-20-client-document-desk.md`  
**Spec:** `docs/superpowers/specs/2026-12-20-client-document-desk.md`

## Scope completed

Tasks 1–6 (Phases 1–3 of the plan): schema and types, starter templates, checklist state/progress, client and checklist data access, expiring upload-link tokens, case creation with client/template snapshot, checklist and portal-link APIs, consultant checklist panel, public mobile upload portal, public upload route, and delete-time checklist status recalculation.

## Verification

| Command | Result |
|---|---|
| `pnpm typecheck` | PASS |
| `pnpm lint` | PASS (0 errors, 0 warnings) |
| `pnpm test` | PASS — 60 files, 351 tests |
| `pnpm build` | PASS — Next.js 16.4.6 production webpack build; new routes present |

## Security / safety checks

- Public upload token: 32 random bytes, base64url encoded; SHA-256 hash is the only value stored.
- New upload link revokes prior active links for the case.
- Expired/revoked links are rejected before file processing.
- Cross-case checklist item ids are rejected.
- Duplicate files are rejected case-wide without resetting approved checklist items.
- New uploads to an approved item return the item to `received`.
- Deleting the last document for an item recalculates the item to `missing`.
- Public portal receives only case title, client display name, checklist metadata, and safe document summaries.
- Migration 0005 enables RLS on `clients`, `checklist_items`, and `upload_links`, with authenticated `SELECT` policies only.
- Same-owner client reference guard trigger prevents cross-tenant client association through direct case updates.
- Copy and UI explicitly avoid eligibility, approval prediction, legal advice, and automatic submission.

## Deferred (next phases)

- Deterministic file preparation: rename, compression, PDF merge/split, manifests.
- Packet QA: extraction mapping and deterministic findings.
- Email/WhatsApp reminders, billing, retention controls, and agency pilot.
