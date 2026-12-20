# Phase 8 — Preparation, Packet QA, and reminder hardening gate

**Date:** 2026-12-20  
**Branch:** `feat/client-document-desk`  
**Plan:** `docs/superpowers/plans/2026-12-20-client-document-desk.md`  
**Spec:** `docs/superpowers/specs/2026-12-20-client-document-desk.md`

## Scope completed

- **Phase 4 — deterministic file preparation:** `document_versions`, safe ordered filenames, sharp image compression, PDF page splitting/merging and raster compression via `pdf-lib` + `pdfjs-dist`, single-package PDFs, source-linked preparation manifest, derived-file signed downloads, repeated preparation replacement, and recursive storage cleanup.
- **Phase 5 — packet QA:** extraction signals for `document_expiry`, `document_date`, and `signature`; deterministic rules for missing required items, processing failures, name/DOB/identifier/relationship conflicts, expired documents, stale financial document dates, signature status, and document-type mismatches; source-linked findings; consultant resolve/dismiss/reopen states; Markdown/JSON QA report; fixture evaluation.
- **Phase 6 — feasible hardening:** missing-item email/WhatsApp draft links recorded as reminders, in-process public upload rate limiting, `MAX_ACTIVE_CASES` plan cap, audit timeline entries, and recursive case-delete cleanup covering originals and derived files.

## Verification

| Command | Result |
|---|---|
| `pnpm typecheck` | PASS |
| `pnpm lint` | PASS (0 errors, 0 warnings) |
| `pnpm test` | PASS — 71 files, 390 tests |
| `pnpm eval:qa` | PASS — precision 1.0, recall 1.0, F1 1.0 on 11 synthetic expected findings |
| `pnpm build` | PASS — Next.js 16.4.6 production webpack build; all new routes present |
| `pnpm e2e` | PASS — 4 Chromium specs, 4 passed in 6.2m against live Supabase + Fireworks; includes new document-desk flow |

## Safety boundaries

- File preparation never overwrites originals; derived versions are separately tracked in `document_versions`.
- QA findings are labelled consultant review aids and never eligibility, legal sufficiency, or approval predictions.
- Reminders are drafts/deep links; the server does not send third-party messages automatically.
- Public uploads have an in-process rate limit and existing token, type, size, duplicate, and cross-case guards.
- RLS is enabled on `document_versions`, `qa_findings`, and `reminders` with owner-scoped SELECT only; privileged writes remain server-side after ownership verification.
- `MAX_ACTIVE_CASES` is a plan cap; actual Stripe/Razorpay billing still requires provider credentials.

## External items still required

- Apply migrations `0006_document_preparation.sql`, `0007_packet_qa.sql`, and `0008_reminders.sql`.
- Stripe/Razorpay account and price configuration for billing.
- Meta WhatsApp Business account and approved templates if automated WhatsApp delivery is desired.
- Real agency pilot with 3–5 firms for workflow validation and metrics.
