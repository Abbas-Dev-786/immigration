# IdentityGraph — 2-Minute Demo Script

**Target time:** 1:50 (2:00 hard ceiling)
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

## 1:50 beat sheet (10-second buffer)

| Time      | Beat                                              | Screen and action                                                                                            | Spoken line                                                                                                                                                  |
| --------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0:00–0:10 | **1. Problem**                                    | `/cases`                                                                                                     | “Immigration packets mix names, calendars, missing fields—and lookalikes. Extraction alone doesn’t prove whether two records are the same person.”           |
| 0:10–0:20 | **2. Upload 8 synthetic documents**               | New case → **Load synthetic demo case**; point at D1–D8                                                      | “I load eight synthetic documents—never real client records.”                                                                                                |
| 0:20–0:38 | **3. Run concurrent extraction**                  | Click **Run analysis** with **Concurrent**; watch live statuses and the pinned model in run history          | “Eight documents run four at a time through one pinned open-weight model on Fireworks Nexus. Every fact keeps its raw value, page, and quote.”               |
| 0:38–0:48 | **4. Open D1 ↔ D7**                               | **Candidates** tab → `D1 ↔ D7`                                                                               | “The names look similar, but date of birth, place, and passport number conflict. Similar names are not identity.”                                            |
| 0:48–0:57 | **5. Click Cross-examine**                        | Click **Cross-examine**; keep the deterministic comparison visible                                           | “Two grounded AI agents argue opposite sides. They can cite only this candidate’s deterministic facts.”                                                      |
| 0:57–1:08 | **6. Prosecutor examines the lookalike conflict** | Show Prosecutor column and cited fact chips; briefly show Advocate                                           | “When generation succeeds, the Prosecutor focuses on those conflicts and cites extracted fact IDs. This is AI-generated review support—not a decision.”      |
| 1:08–1:16 | **7. Human rejects**                              | In human review controls, choose **Reject**, add note `Lookalike: DOB, place, and passport conflict`, submit | “The human reviewer rejects the link. IdentityGraph never merges automatically.”                                                                             |
| 1:16–1:28 | **8. Export proof pack**                          | Click **Export proof pack**; open/download the Markdown artifact                                             | “One click exports a filing-grade proof pack—an audit artifact, not a legal filing—with sources, facts, comparisons, AI arguments, and the human rejection.” |
| 1:28–1:41 | **9. Show audit trail**                           | Scroll the downloaded proof-pack audit section, then switch to the app’s **Audit timeline**                  | “The chain is complete: source → fact → comparison → cross-examination → human decision → audit, with actor, time, model, and prompt version.”               |
| 1:41–1:50 | **10. Close with the safety line**                | Return to the candidate panel                                                                                | “IdentityGraph gives caseworkers an auditable adversarial review—not an automated identity decision.”                                                        |

## Time control and fallback

- The primary target is **1:50**, leaving a 10-second buffer before the 2:00 hard ceiling.
- The live-extraction budget is **20 seconds** (approximately 0:20–0:40).
- If extraction is not complete at **0:40**, stop waiting immediately. Say: “This case was processed a moment ago with the same pinned model and pipeline—here is the result.” Switch to the pre-processed tab and resume at beat 4 by **0:42**. Do not wait for the background run.
- If cross-examination has not returned by **1:00**, stop waiting and show the deterministic D1 ↔ D7 conflicts. Continue to the human rejection at **1:08**; if the failure state arrives, show it honestly.
- If proof-pack export has not completed by **1:26**, continue speaking about the audit chain and open the file as soon as it lands. Do not extend the close past **1:50**.
- If the browser blocks the download, open the completed file from the browser’s download list without changing or fabricating its contents. If no file was produced, say so honestly and continue with the in-app audit timeline.
- Never fake or pre-record an AI result. A failed model call or rejected argument is shown honestly within the same time budget.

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
