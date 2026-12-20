# Client Document Desk — Product and Technical Spec

**Date:** 2026-12-20  
**Status:** Approved direction for implementation  
**Working name:** IdentityGraph Document Desk (rename later after customer validation)

## 1. Product direction

Build a B2B client document collection and pre-submission QA workspace for small immigration consultancies.

The first customer is a solo consultant or 1–10 person agency. The first workflow is a consultant-editable starter checklist for a Canada study permit packet. The product does not determine eligibility, predict approval, give legal advice, rewrite documents to evade scrutiny, or submit anything to a government authority.

## 2. Core promise

> Clients upload from their phone. The system tracks missing items, preserves originals, and gives the consultant a source-linked review trail.

The consultant remains the decision-maker. A starter checklist is explicitly labelled as a starting point that must be verified against current requirements for the client's intake.

## 3. First vertical slice

1. A signed-in consultant creates a case with a client and a starter checklist.
2. The case workspace shows checklist progress and lets the consultant add an item or approve/reopen an item.
3. The consultant generates a secure, expiring client upload link.
4. The client opens the public mobile-first page without an account, sees what is missing, and uploads files to a specific checklist item.
5. Uploads are validated by magic bytes, size, count, and SHA-256 duplicate detection; originals remain private.
6. The consultant sees received files and can approve or reopen each checklist item.
7. Every meaningful action is written to the append-only case audit trail.

## 4. Safety boundaries

- No eligibility or approval scoring.
- No legal-advice chat.
- No automatic government submission.
- No document rewriting to evade review.
- Checklist templates are labelled starter templates; consultants verify requirements.
- Upload links contain high-entropy tokens; only a SHA-256 hash is stored in the database.
- Public portal responses expose only the case title, client display name, checklist metadata, and safe document summaries.
- Portal uploads use server-side ownership resolution from the token, never a client-supplied case id or owner id.

## 5. Data model additions

- `clients`: agency-owned client contact record.
- `cases.client_id`, `cases.template_key`: optional association with a client and starter template.
- `checklist_items`: per-case checklist snapshot with status, instructions, required flag, ordering, consultant note, and approval time.
- `upload_links`: case-scoped expiring link with hashed token, revocation, creator, and last-used timestamp.
- `documents.checklist_item_id`, `documents.upload_source`: assign uploads to checklist items and record whether the consultant or client uploaded them.

Checklist statuses: `missing`, `received`, `needs_review`, `approved`.

## 6. Non-goals for this slice

- Automated file compression, splitting, merging, or renaming.
- Cross-document inconsistency detection.
- Email or WhatsApp reminder delivery.
- Billing.
- Custom domains or agency branding.
- Changes to the existing IdentityGraph reconciliation/courtroom workflow; it remains available but secondary.
