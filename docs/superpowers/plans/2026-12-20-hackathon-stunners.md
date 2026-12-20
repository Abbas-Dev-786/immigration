# Hackathon Stunner Features Implementation Plan

**Goal:** Add the highest-impact judge-facing capabilities on top of the Client Document Desk and AI intake workflow.

**Architecture:** Extend existing evidence, intake, QA, and preparation primitives. Keep all AI outputs grounded and citation-validated; keep every assignment or finding reviewable by the consultant. New public/AI endpoints remain server-only and token/ownership guarded.

## Tasks

1. **Smart Document Sorter** — classify an uploaded file against case checklist items with a pinned vision model; return a suggested slot + confidence; public portal supports mixed-file upload, per-file override, and confirm.
2. **Case Evidence Matrix + Evidence Lens** — cross-source matrix for canonical identity facts (intake + documents), with conflict states and a side-by-side source-evidence panel.
3. **Ask the Case** — case-scoped grounded Q&A with validated citations to intake answers, extracted facts, checklist items, and QA findings.
4. **Review Packet ZIP** — one-click download containing prepared/original documents, intake brief, QA report, preparation manifest, and audit trail.
5. **AI Trust / Telemetry panel** — pinned model, run duration, concurrency, usage/retries, QA resolution, and intake summary status.
6. **Cross-case document reuse detector** — surface when the same file hash appears in another case owned by the same agency, framed as a review alert.
7. **Adaptive AI follow-up interview** — model-generated factual follow-up for vague intake answers, stored separately and shown to consultant.
8. **Pre-submission Red Team** — grounded Advocate/Challenger review over checklist state and QA findings; immutable, citation-validated, non-legal review output.

## Constraints

- No eligibility decisions, approval predictions, legal advice, or misrepresentation coaching.
- Every AI feature uses the pinned Fireworks model and strict structured output.
- No AI result is authoritative; consultant review remains the decision layer.
- Existing 5 E2E specs and 427 tests must remain green.
