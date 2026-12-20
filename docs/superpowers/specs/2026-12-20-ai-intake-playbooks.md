# AI-Guided Intake and Playbook Engine — Spec

**Date:** 2026-12-20  
**Status:** Implementation in progress  
**Builds on:** `2026-12-20-client-document-desk.md`

## Product direction

Add an **AI-guided client intake interview** as the front door of the Client Document Desk. Immigration consultants select a versioned, consultant-verifiable playbook for a country and application route; the client completes a secure text-first interview; the system produces a structured case brief, follow-up questions, and an answer-to-document QA layer.

The product remains workflow and preparation software. It does not decide eligibility, predict approval, provide legal advice, or coach clients to misrepresent facts.

## First vertical slice

1. **Playbook catalog:** versioned playbooks for Canada study permit, Canada visitor visa, and UK student visa starter workflows. Each playbook defines intake questions and references a starter checklist template.
2. **Case creation:** consultant chooses a playbook; the case snapshots the playbook key/version and checklist template.
3. **Secure intake link:** consultant creates an expiring high-entropy intake link. Only a SHA-256 hash is stored.
4. **Public intake interview:** mobile-first, one question at a time, with text/date/select/boolean inputs, save-and-resume, and no client account.
5. **AI intake summary:** after required questions are answered, a pinned Fireworks model produces a grounded summary and follow-up questions. Every cited question key is validated; model failure never loses answers.
6. **Consultant intake panel:** playbook context, link generation, completion state, answers, AI summary, and follow-up questions.
7. **Answer-to-document QA:** canonical intake facts (name, DOB, passport number/expiry) are compared with extracted document facts and produce source-linked findings.

## Data model

- `cases.playbook_key`, `cases.playbook_version` — snapshot of selected playbook.
- `intake_sessions` — case-scoped, hashed-token, expiring interview session; status, completion, summary, summary status, cited question keys.
- `intake_answers` — one stored answer per session/question key.

All new tables have RLS with owner-scoped SELECT only. Public intake routes resolve the case from the token; the request never supplies a case id or owner id.

## Answer semantics

- Questions are factual, not legal conclusions.
- Answers are stored verbatim after trimming and length validation.
- Canonical keys are used only for deterministic QA comparison.
- AI summaries may cite only supplied question keys.
- Missing required answers block completion.
- Follow-up questions are suggestions for the consultant/client; they are not legal advice.

## Out of scope for this slice

- Voice interviews.
- Automated messaging providers.
- Consultant-authored custom playbooks in the database (catalog is versioned in code for now).
- Automated government submission.
- Eligibility or approval scoring.
