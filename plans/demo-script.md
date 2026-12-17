# IdentityGraph — 2-Minute Demo Script

**Total time:** 2:00
**Format:** screen recording on HackerSquad — **human speaker**, no AI voiceover
**Tone:** calm, precise, evidence-first. Never claim identity verification or a legal decision.

---

## Pre-demo checklist (5 minutes before recording)

- [ ] `pnpm dev` is running and you are signed in with the demo account.
- [ ] Load one **fresh** synthetic demo case (8 documents, not yet processed) for the live run.
- [ ] Keep one **already processed** synthetic case open in a second tab as a latency fallback.
- [ ] Confirm `.env` pins `FIREWORKS_MODEL_ID=accounts/fireworks/models/glm-5p3-flash` (no router, no closed fallback).
- [ ] Rehearse the D1 ↔ D7 click path: Candidates tab → D1 ↔ D7 → **Cross-examine** → **Reject**.
- [ ] Confirm the **Export proof pack** action downloads a Markdown file before recording.
- [ ] Keep `plans/evidence/eval-report.json` and `plans/evidence/bench-report.json` available for judge questions; do not invent or round new benchmark numbers.
- [ ] Set browser zoom to ~110% and use a ~1440px window so the three-column workspace is visible.
- [ ] Turn notifications off. Never show real client data.

## 2-minute beat sheet

| Time | Beat | Screen and action | Spoken line |
|---|---|---|---|
| 0:00–0:12 | **1. Problem** | `/cases` | “Immigration packets mix transliterations, reordered names, different calendars, missing fields—and lookalike identities. Extraction alone doesn’t tell a reviewer whether two records are the same person, or where every claim came from.” |
| 0:12–0:24 | **2. Upload 8 synthetic documents** | New case → **Load synthetic demo case**; point at D1–D8 | “I load eight synthetic documents—never real client records: a passport, a scanned Dari birth certificate, applications, a travel record, a family attestation, a government record, a second passport, and a statement.” |
| 0:24–0:42 | **3. Run concurrent extraction** | Click **Run analysis** with **Concurrent**; watch live statuses and the pinned model in run history | “The eight documents run concurrently, four at a time, through one pinned open-weight model on Fireworks Nexus. Each fact keeps its raw value, source page, and quote; one failed document would not abort the case.” |
| 0:42–0:54 | **4. Open D1 ↔ D7** | **Candidates** tab → `D1 ↔ D7` | “This second passport looks similar, but the deterministic comparison already flags the date of birth, place, and passport number as conflicts. Similar names are not identity.” |
| 0:54–1:04 | **5. Click Cross-examine** | Click **Cross-examine**; keep the deterministic comparison visible while the request runs | “Now I ask two grounded AI agents to argue this hypothesis in opposite directions. They can cite only facts from this candidate’s deterministic evidence.” |
| 1:04–1:16 | **6. Prosecutor catches the lookalike conflict** | Show Prosecutor column and cited fact chips; briefly show Advocate | “The Prosecutor catches the lookalike conflict: different birth dates, places, and passport numbers. Every argument is labelled AI-generated and cites extracted fact IDs—not a decision.” |
| 1:16–1:25 | **7. Human rejects** | In human review controls, choose **Reject**, add note `Lookalike: DOB, place, and passport conflict`, submit | “The human reviewer rejects the link. IdentityGraph never merges automatically—the adversarial review informs the reviewer; it does not decide.” |
| 1:25–1:38 | **8. Export proof pack** | Click **Export proof pack**; open/download the Markdown artifact | “One click exports a filing-grade proof pack: an audit artifact, not a legal filing. It records source documents, raw and normalized facts, deterministic comparisons, AI arguments with citations, and the human rejection.” |
| 1:38–1:52 | **9. Show audit trail** | Scroll the downloaded proof-pack audit section, then switch to the app’s **Audit timeline** | “The chain is complete: source → fact → comparison → grounded cross-examination → human decision → audit event, with actor, time, model, and prompt version.” |
| 1:52–2:00 | **10. Close with the safety line** | Return to the candidate panel | “IdentityGraph gives caseworkers an auditable adversarial review—not an automated identity decision.” |

## Things to point at (judges look for these)

- Persistent banner: **“Synthetic data demo — do not upload real client records.”**
- The pinned model ID in run history and cross-examination metadata: `accounts/fireworks/models/glm-5p3-flash`.
- **“Match ranking score”** with the sub-label that it is a review priority, not a probability.
- D1 ↔ D7 deterministic conflict rows before any AI argument appears.
- **“Adversarial cross-examination”**, **“AI-generated”**, and **“The human reviewer remains the decision-maker.”**
- Advocate and Prosecutor cited-fact chips; each chip points to a deterministic extracted fact.
- **“Argument rejected”** and **“No cross-examination generated”** states, if they occur; show the exact reason honestly.
- Human **Reject** control and resulting review-history entry.
- **“Export proof pack”** and the downloaded Markdown file.
- Proof-pack boundary: **“Audit artifact — not a legal filing.”**
- App audit timeline entries with reviewer, timestamp, and note.
- Graph legend: **“Edges are provisional hypotheses until reviewed — not verified identities.”**

## Fallback plan

- If the live extraction exceeds about 45 seconds, switch to the pre-processed case and say: “This case was processed a moment ago with the same pinned model and pipeline—here is the result.” Continue from D1 ↔ D7.
- If cross-examination is slow, keep talking through the deterministic D1 ↔ D7 conflicts. Do not fill the silence with an unsupported conclusion.
- If a model call fails, show the honest **No cross-examination generated** state and exact reason. Say: “The model call failed; the deterministic comparison remains authoritative.”
- If an AI argument is rejected, show the rejection reason and say: “The argument failed grounding validation, so no AI argument is displayed.”
- If the browser download is blocked, open the downloaded file from the browser’s download list. Never fabricate the proof-pack content.

## What not to say

- Do not say “verified identity,” “confidence score,” “probability,” or “match percentage.”
- Do not make legal, eligibility, credibility, fraud, or case-outcome claims.
- Do not call the proof pack a legal filing or a submission-ready immigration form.
- Do not call hosted Fireworks inference “on-device” or “private.”
- Do not claim a new benchmark number. If asked, open the existing evaluation and benchmark reports.

## Optional judge-question extensions

- **“Why AI?”** — show `plans/evidence/eval-report.json`: extraction precision/recall per attribute type, state accuracy, label accuracy, lookalike false positives, and conflict detection.
- **“Why concurrent?”** — show `plans/evidence/bench-report.json`: the observed sequential and concurrent wall times and observed speedup.
- **“What stops hallucination?”** — show a valid cited-fact chip, then explain that out-of-role and unknown citations are rejected before display; the deterministic comparison remains authoritative.
- **“How is this auditable?”** — scroll the proof-pack source, fact, comparison, cross-examination, human-decision, and audit sections.
