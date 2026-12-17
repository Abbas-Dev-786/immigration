# IdentityGraph — 2-Minute Demo Script

**Total time:** 2:00
**Format:** screen recording on HackerSquad — **human speaker**, no AI voiceover (submission requirement)
**Tone:** calm, precise, evidence-first. Never claim identity verification.

---

## Pre-demo checklist (5 minutes before recording)

- [ ] `pnpm dev` running; signed in with the demo account (or a fresh signup).
- [ ] One **fresh** synthetic demo case loaded (8 documents, not yet processed) for the live run.
- [ ] One **already processed** demo case open in a second tab as fallback (28 candidates, 10 conflicts, 1 accepted / 1 rejected / 1 deferred if you want to show the audit trail).
- [ ] `.env` has the pinned `FIREWORKS_MODEL_ID=accounts/fireworks/models/glm-5p3-flash` (no router).
- [ ] `plans/evidence/bench-report.json` numbers at hand (sequential vs concurrent wall times).
- [ ] Browser zoom ~110%, window ~1440px wide so the 3-column workspace is visible.
- [ ] Notifications off; no real client data anywhere on screen.

## Beat sheet

| Time | Beat | Screen | Spoken line |
|---|---|---|---|
| 0:00–0:15 | **Problem** | `/cases` | "One case, eight records, inconsistent names and dates. A document extractor alone can't reconcile them — a caseworker still has to reason across records and trace every claim to its source." |
| 0:15–0:30 | **Input** | Case workspace — left rail with D1–D8 | "Here are eight synthetic records: a passport, a scanned Dari birth certificate with a Jalali date, a travel record, a family attestation, a government record, a second passport that belongs to a lookalike person, and a supporting statement." (Open D2 once to show the scanned page; close.) |
| 0:30–0:50 | **Model contribution** | Click **Run analysis** (Concurrent) — watch live statuses | "IdentityGraph sends the documents concurrently through a pinned open-weight model on Fireworks Nexus — four in flight at once. Every extracted fact carries its page, quote and raw value; a failed document never aborts the case." (Wait for summary: 8 completed, 0 failed · 28 candidates · 10 conflicts.) |
| 0:50–1:20 | **Reconciliation** | **Candidates** tab → **D1 ↔ D2** | "Name tokens match after a curated Persian–Latin transliteration table, the Jalali date ۱ فروردین ۱۳۶۹ converts deterministically to 21 March 1990, and Kabul agrees. The 81.3 is a transparent match ranking score — not a probability. The AI-generated summary cites only the fact IDs supplied to it." (Point at quotes + page numbers, breakdown bars, cited-fact chips.) |
| 1:20–1:40 | **Safety** | D1 ↔ D7 → **Reject** with note; D5 ↔ D8 → **Defer** with note | "D7 looks similar — Mariam instead of Maryam — but the date of birth, place and passport number all conflict. Name similarity isn't identity: the system surfaces the conflict and the reviewer rejects it. On D5–D8 the statement calls Ahmad her brother while other records say father — deferred for human review, not silently merged." |
| 1:40–1:55 | **Auditability** | **Audit timeline** tab + **Run history** card | "Every decision is appended to an audit trail with actor, timestamp and note. Run history records the model, mode and observed duration — and our benchmark measured sequential versus concurrent on the same eight documents." (Read the two wall times + speedup.) |
| 1:55–2:00 | **Close** | Back to workspace | "IdentityGraph turns inconsistent records into reviewable evidence — not automated identity decisions." |

## Things to point at (judges look for these)

- Persistent banner: **"Synthetic data demo — do not upload real client records"**.
- **"Match ranking score"** with the sub-label *"Priority for review — not a probability of identity"*.
- **"AI-generated summary"** label + cited fact chips (grounding validation rejects unknown citations).
- Attribute states as text + icon + colour: `Possible equivalent`, `Agrees`, `Conflict`, `Missing`, `Not comparable`.
- Raw value, normalized value, quote, page number and "Image transcription — approximate locator" on D2.
- Graph legend: *"Edges are provisional hypotheses until reviewed — not verified identities."*
- Review status changes (`Needs review` → `Accepted by reviewer` / `Rejected by reviewer` / `Deferred`) and audit entries with reviewer email.

## Fallback plan (if live latency spikes)

- If the live run takes longer than ~75 seconds, switch to the pre-processed demo case tab and say: *"This case was processed with the same pinned model a moment ago — here is the result."*
- **Never fake results.** If a candidate's AI summary was rejected, show it honestly: *"the model's summary cited unsupported evidence, so it was discarded and the deterministic comparison stands."*
- If Fireworks returns a rate limit, the run retries with backoff; a failed document shows an actionable error and can be retried without reprocessing the others.

## What not to say

- Not "verified identity", "confidence score", "probability", "match percentage".
- No legal conclusions or immigration-eligibility claims.
- Don't call hosted inference "on-device" or "private" — it is hosted Fireworks inference over synthetic data.

## Optional 20-second extension (if the judge asks "why AI?")

Show `plans/evidence/eval-report.json` numbers: extraction recall/precision per attribute type, state accuracy 140/140, label accuracy 28/28, lookalike false positives 0/7, conflict detection 10/10 — plus the sequential vs concurrent wall-clock from `bench-report.json`.
