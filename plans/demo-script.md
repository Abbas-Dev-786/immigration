# IdentityGraph — 2-Minute Demo Script

**Target time:** 1:50 (2:00 hard ceiling)
**Format:** screen recording on HackerSquad — **human speaker**, no AI voiceover
**Tone:** calm, precise, evidence-first. Never claim identity verification or a legal decision.

---

## The workspace in one glance (two-pane Case Cockpit)

- **Case Cockpit header** — case title, status badge, count chips (`8 documents`, `28 candidates`, `N conflicts`), last-run status, and the **Export** (Export Center) and **Delete case** actions.
- **Guided workflow strip** — six steps (`Upload documents`, `Run analysis`, `Review candidates`, `Cross-examine`, `Record decision`, `Export proof pack`) with a `Next: …` line and text state labels (`Done` / `Next` / `Ready`). It reflects the case state when the page loads and never blocks an action.
- **Evidence Canvas** (left pane) — one card with **Graph** (default), **Candidates** and **Audit** tabs, followed by the **Analysis**, **Documents** and **Run history** panels, and the collapsible **Evidence Tray**.
- **Candidate Inspector** (right pane, side by side from 1024px wide) — orientation guidance until a candidate is selected, then five sections: **Verdict**, **Evidence comparison**, **Courtroom**, **Human decision**, **Review history** (collapsed until opened).

## Pre-demo checklist (5 minutes before recording)

- [ ] `pnpm dev` is running and you are signed in with the demo account.
- [ ] Load one **fresh** synthetic demo case (8 documents, not yet processed) for the live run.
- [ ] Keep one **already processed** synthetic case open in a second tab as a latency fallback.
- [ ] Confirm `.env` pins `FIREWORKS_MODEL_ID=accounts/fireworks/models/glm-5p3-flash` (no router, no closed fallback).
- [ ] Rehearse the D1 ↔ D7 click path: **Candidates** tab → `D1 ↔ D7` row → **Candidate Inspector** opens on the right → **Courtroom** → **Cross-examine** → **Human decision** → **Reject** → expand **Review history**.
- [ ] Confirm the **Export** button in the cockpit header opens the Export Center and **Proof pack → Markdown** downloads a Markdown file before recording.
- [ ] Keep `plans/evidence/eval-report.json` and `plans/evidence/bench-report.json` available for judge questions; do not invent or round new benchmark numbers.
- [ ] Use a ~1440×900 window at 100–110% browser zoom so the two-pane Case Cockpit is visible (two panes from 1024 CSS px; the inspector is a fixed 400px from 1280 CSS px).
- [ ] Turn notifications off. Never show real client data.

## 1:50 beat sheet (10-second buffer)

| Time      | Beat                                              | Screen and action                                                                                                                                                                | Spoken line                                                                                                                                                  |
| --------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0:00–0:10 | **1. Problem**                                    | `/cases`                                                                                                                                                                         | “Immigration packets mix names, calendars, missing fields—and lookalikes. Extraction alone doesn’t prove whether two records are the same person.”           |
| 0:10–0:20 | **2. Upload 8 synthetic documents**               | New case → **Load synthetic demo case**; point at the cockpit header’s `8 documents` chip and the workflow strip’s `Next: Run analysis`                                           | “I load eight synthetic documents—never real client records.”                                                                                                |
| 0:20–0:38 | **3. Run concurrent extraction**                  | In the **Analysis** panel click **Run analysis** with **Concurrent**; watch the live analysis status, document rows, then `Last run completed in…` and the **Run history** entry  | “Eight documents run four at a time through one pinned open-weight model on Fireworks Nexus. Every fact keeps its raw value, page, and quote.”               |
| 0:38–0:48 | **4. Open D1 ↔ D7**                               | **Candidates** tab → `D1 ↔ D7` row; the **Candidate Inspector** opens on the right (the **Evidence Tray** auto-opens below the left-pane panels)                                   | “The names look similar, but date of birth, place, and passport number conflict. Similar names are not identity.”                                            |
| 0:48–0:57 | **5. Click Cross-examine**                        | In the inspector’s **Courtroom** section click **Cross-examine**; keep the deterministic **Evidence comparison** visible above it                                                  | “Two grounded AI agents argue opposite sides. They can cite only this candidate’s deterministic facts.”                                                      |
| 0:57–1:08 | **6. Prosecutor examines the lookalike conflict** | Show the **Prosecutor** argument card and its **Cited deterministic facts** cards (attribute, raw value, quote, page); briefly show the **Advocate** card; point at `Validated citations` and the `AI-generated` badge | “When generation succeeds, the Prosecutor focuses on those conflicts and cites extracted fact IDs. This is AI-generated review support—not a decision.”      |
| 1:08–1:16 | **7. Human rejects**                              | In **Human decision**, type `Lookalike: DOB, place, and passport conflict`, click **Reject**, point at the `Decision recorded: Rejected` toast, then expand **Review history**   | “The human reviewer rejects the link. IdentityGraph never merges automatically.”                                                                             |
| 1:16–1:28 | **8. Export proof pack**                          | In the cockpit header click **Export** → **Proof pack → Markdown**; open the downloaded artifact                                                                                   | “From the Export Center, one download gives a filing-grade proof pack—an audit artifact, not a legal filing—with sources, facts, comparisons, AI arguments, and the human rejection.” |
| 1:28–1:41 | **9. Show audit trail**                           | Scroll the downloaded proof-pack audit section, then switch to the **Audit** tab in the Evidence Canvas                                                                           | “The chain is complete: source → fact → comparison → cross-examination → human decision → audit, with actor, time, model, and prompt version.”               |
| 1:41–1:50 | **10. Close with the safety line**                | Return to the **Candidate Inspector**                                                                                                                                            | “IdentityGraph gives caseworkers an auditable adversarial review—not an automated identity decision.”                                                        |

## Time control and fallback

- The primary target is **1:50**, leaving a 10-second buffer before the 2:00 hard ceiling.
- The live-extraction budget is **20 seconds** (approximately 0:20–0:40).
- If extraction is not complete at **0:40**, stop waiting immediately. Say: “This case was processed a moment ago with the same pinned model and pipeline—here is the result.” Switch to the pre-processed tab and resume at beat 4 by **0:42**. Do not wait for the background run.
- If cross-examination has not returned by **1:00**, stop waiting and show the deterministic D1 ↔ D7 conflicts in **Evidence comparison**. Continue to the human rejection at **1:08**; if the failure state arrives, show it honestly.
- If proof-pack export has not completed by **1:26**, continue speaking about the audit chain and open the file as soon as it lands. Do not extend the close past **1:50**.
- If the browser blocks the download, open the completed file from the browser’s download list without changing or fabricating its contents. If no file was produced, say so honestly and continue with the in-app **Audit** tab.
- Never fake or pre-record an AI result. A failed model call or rejected argument is shown honestly within the same time budget.

## Things to point at (judges look for these)

- Persistent banner: **“Synthetic data demo — do not upload real client records.”**
- **Case Cockpit header**: title, status, `documents` / `candidates` / `conflicts` chips, and last-run status.
- **Guided workflow strip**: `Next: …` plus `Done` / `Next` / `Ready` text labels, and the line **“Human reviewer decides · AI only prepares evidence”**. It is rendered from case state when the page loads; the live per-candidate work happens in the Candidate Inspector (Courtroom → Human decision).
- **Evidence Canvas** tabs: **Graph**, **Candidates**, **Audit**; the graph legend **“Edges are provisional hypotheses until reviewed — not verified identities.”** and status words on edges.
- **Candidate Inspector** sections: **Verdict** (with **“Match ranking score”** and **“Priority for review — not a probability of identity”**), **Evidence comparison**, **Courtroom**, **Human decision**, **Review history**.
- **Evidence Tray** (auto-opens on selection, collapsible): `Deterministic evidence` badge, and per attribute **Raw value**, **Normalized value**, **Source quote**, **Page**, **comparison state** and **comparison method**.
- **Courtroom Spotlight**: **“AI-generated”** badge, **“AI-generated adversarial review — not a decision.”**, the full-width **Cross-examine** button, **“Validated citations”**, and **“Cited deterministic facts”** cards showing attribute, raw value, quote and page.
- **“Argument rejected”** and **“No cross-examination generated”** states, if they occur; show the exact reason honestly.
- Human **Reject** control, the `Decision recorded: Rejected` toast, and the **Review history** entry.
- **Export Center**: **Export** → **Proof pack → Markdown / JSON** and **Case record → Markdown / JSON**, with the note **“Audit artifact — not a legal filing.”**
- Proof-pack boundary line: **“Audit artifact — not a legal filing.”**
- **Audit** tab entries with reviewer, timestamp, and note.

## What not to say

- Do not say “verified identity,” “confidence score,” “probability,” or “match percentage.”
- Do not make legal, eligibility, credibility, fraud, or case-outcome claims.
- Do not call the proof pack a legal filing or a submission-ready immigration form.
- Do not call hosted Fireworks inference “on-device” or “private.”
- Do not claim a new benchmark number. If asked, open the existing evaluation and benchmark reports.

## Optional judge-question extensions

- **“Why AI?”** — show `plans/evidence/eval-report.json`: extraction precision/recall per attribute type, state accuracy, label accuracy, lookalike false positives, and conflict detection.
- **“Why concurrent?”** — show `plans/evidence/bench-report.json`: the observed sequential and concurrent wall times and observed speedup.
- **“What stops hallucination?”** — show a **Cited deterministic facts** card, then explain that out-of-role and unknown citations are rejected before display; the deterministic comparison and Evidence Tray remain authoritative.
- **“How is this auditable?”** — scroll the proof-pack source, fact, comparison, cross-examination, human-decision, and audit sections.
- **“How do you keep the human in control?”** — show **Human decision** (Accept / Reject / Defer / Reopen) and the **Review history** section; the AI has no decision control anywhere in the workspace.
- **“Is it accessible or usable on a phone?”** — press `Tab` once from the top of the page to reveal the **Skip to main content** link and focus rings; narrow the window to show the single-column stack (the Playwright flow checks 390×844, 768×1024, 1024×768 and 1280×900 with no page-level horizontal overflow).
