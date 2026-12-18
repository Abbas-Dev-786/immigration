# Two-Pane Workspace Redesign — Design

**Status:** Proposed for approval  
**Date:** 2026-12-18  
**Project:** IdentityGraph  
**Scope:** Case workspace UI/UX redesign

---

## 1. Intent

Replace the current three-column, card-heavy workspace with a **two-pane product cockpit** that makes the reviewer’s job obvious:

1. Understand the case.
2. Inspect evidence.
3. Cross-examine a candidate.
4. Record a human decision.
5. Export an audit artifact.

The redesign should make IdentityGraph feel like a professional immigration review tool, not a debug console.

---

## 2. Goals

### Product goals

1. Make the primary workflow unmistakable.
2. Reduce visual clutter and nested-card noise.
3. Give the evidence graph room to breathe.
4. Make candidate inspection feel like a focused review, not a wall of cards.
5. Keep the human decision visually and semantically primary.
6. Make the adversarial courtroom feel like a first-class feature.
7. Make export actions discoverable without competing with the main workflow.
8. Improve responsiveness on laptop, tablet, and mobile widths.

### UX goals

1. **Orient** — reviewer should understand case status in under 5 seconds.
2. **Focus** — one primary working area at a time.
3. **Inspect** — candidate details should read like a case file.
4. **Decide** — accept/reject/defer should feel like the main action.
5. **Audit** — every action should be traceable without leaving the workspace.

### Accessibility goals

1. WCAG 2.2 AA target.
2. Keyboard-first navigation.
3. Visible focus states.
4. Clear landmarks and heading hierarchy.
5. Reduced-motion support.
6. Sufficient color contrast.
7. No color-only status meaning.

---

## 3. Non-goals

- No change to backend APIs.
- No change to reconciliation logic.
- No new case-management features.
- No automatic identity decisions.
- No legal advice or eligibility claims.
- No new authentication flow.
- No redesign of the marketing landing page.
- No redesign of the login/signup screens in this pass.

---

## 4. Design principles

1. **Calm authority** — professional, quiet, evidence-first.
2. **One primary action** — the next step should always be visually obvious.
3. **Progressive disclosure** — show summary first, details on demand.
4. **Human-in-the-loop clarity** — AI supports; the human decides.
5. **Auditability as UI** — provenance and decisions are visible, not buried.
6. **Density with air** — compact enough for experts, spacious enough to scan.

---

## 5. Layout

### Current problems

- Three fixed columns compete for attention.
- The right panel is always visible, even when no candidate is selected.
- The left rail duplicates controls and explanations.
- The graph, table, and detail panel all have equal visual weight.
- Export sits above the core run action.
- Too many nested cards create visual noise.

### New structure

```text
┌────────────────────────────────────────────────────────────┐
│ App header + synthetic-data notice                          │
├────────────────────────────────────────────────────────────┤
│ Case cockpit header                                         │
│ Title · status · counts · last run · primary actions        │
├──────────────────────────────┬─────────────────────────────┤
│                              │                             │
│  Evidence canvas             │  Candidate inspector         │
│  ─ Graph / Candidates / Audit│  ─ Verdict summary           │
│                              │  ─ Evidence comparison       │
│                              │  ─ Courtroom                 │
│                              │  ─ Human decision            │
│                              │  ─ Review history            │
│                              │                             │
└──────────────────────────────┴─────────────────────────────┘
```

### Pane 1 — Evidence canvas

Contains:

- A segmented tab control:
  - **Graph**
  - **Candidates**
  - **Audit**
- The graph becomes the default view after analysis.
- The candidate table is compact and sortable.
- The audit timeline is read-only and chronological.

### Pane 2 — Candidate inspector

Appears only after a candidate is selected.

Before selection, the right pane shows a compact orientation state:

> Select a candidate link to inspect its evidence, run a cross-examination, and record a decision.

After selection, the inspector contains:

1. **Verdict summary**
   - Pair
   - Review status
   - Evidence label
   - Match ranking score
   - Conflict count
2. **Evidence comparison**
   - Raw value
   - Normalized value
   - Source quote
   - Page number
3. **Courtroom**
   - Advocate argument
   - Prosecutor argument
   - Cited fact chips
   - AI-generated label
4. **Human decision**
   - Accept
   - Reject
   - Defer
   - Reopen
   - Optional note
5. **Review history**
   - Chronological decisions
   - Actor
   - Timestamp
   - Note

---

## 6. Case cockpit header

The workspace gains a persistent case summary bar.

Contents:

- Case title
- Case status
- Document count
- Candidate count
- Conflict count
- Last run status
- Primary actions:
  - **Run analysis**
  - **Export proof pack**
  - **Delete case**

This removes duplicate action placement and makes the workflow hierarchy clear.

---

## 7. Component structure

### New components

- `CaseCockpitHeader`
  - Case title, status, counts, and primary actions
- `WorkspaceShell`
  - Two-pane responsive layout
- `EvidenceCanvas`
  - Graph / Candidates / Audit segmented control
- `CandidateInspector`
  - Right-pane inspector shell
- `InspectorSection`
  - Reusable section wrapper with consistent heading, spacing, and divider
- `VerdictSummary`
  - Pair, status, score, label, and conflicts
- `CourtroomPanel`
  - Refactored adversarial cross-examination panel
- `WorkspaceOrientation`
  - Empty-state guidance before candidate selection

### Modified components

- `CaseWorkspace`
  - Replaced by two-pane shell
- `CandidateDetail`
  - Refactored into the inspector sections
- `EvidenceGraph`
  - Cleaner toolbar and legend
- `CandidateTable`
  - Denser, clearer selected state
- `DocumentRail`
  - Simplified into a compact documents panel
- `ProcessControls`
  - Moved into cockpit header and documents panel

---

## 8. Visual language

### Color

- Neutral base with one primary accent.
- Status colors reserved for meaning:
  - Needs review: amber
  - Accepted: green
  - Rejected: red
  - Deferred: violet
- No decorative gradients.
- No color-only status; always pair with text or icon.

### Typography

- Clear hierarchy:
  - Case title: large
  - Section headings: medium
  - Body: readable
  - Metadata: small but accessible
- Numerals use tabular figures for scores and counts.

### Space

- Consistent 4px spacing scale.
- Fewer nested cards.
- More whitespace between major sections.
- Compact rows inside tables and document lists.

### Borders and surfaces

- One primary surface per pane.
- Secondary content uses subtle dividers, not another card.
- Selected candidate uses a clear border and background state.

---

## 9. Interaction model

### Keyboard

- `Tab` follows visual order.
- Candidate rows are buttons.
- Inspector sections are landmarks.
- Primary actions remain native buttons.
- Escape closes any collapsible inspector section.
- No keyboard traps.

### Focus

- Every interactive element has a visible `focus-visible` ring.
- Focused elements are not obscured by sticky headers.
- Selected candidate row remains visible when focused.

### Reduced motion

- Graph animations and transitions respect `prefers-reduced-motion`.
- Spinner remains visible but non-animated where necessary.

---

## 10. Responsive behavior

### Desktop ≥1280px

- Two panes side by side.
- Evidence canvas gets the majority of space.
- Inspector is fixed-width but comfortable.

### Laptop 1024–1279px

- Two panes remain, but inspector narrows.
- Graph toolbar wraps gracefully.

### Tablet 768–1023px

- Evidence canvas and inspector stack vertically.
- Inspector becomes a bottom sheet or collapsible panel.

### Mobile <768px

- Single-column flow.
- Case summary collapses into compact chips.
- Primary actions remain reachable.
- Graph remains available but not the default first view.

---

## 11. Accessibility requirements

1. Skip link before app header.
2. Main landmark wraps the workspace.
3. Headings follow a strict hierarchy:
   - `h1` case title
   - `h2` pane titles
   - `h3` inspector sections
4. All icon-only buttons have `aria-label`.
5. All async status regions use `aria-live="polite"`.
6. Candidate rows expose `aria-pressed` or `aria-current`.
7. Status badges include text, not color alone.
8. Contrast meets AA:
   - Body text ≥4.5:1
   - UI graphics ≥3:1
9. Focus rings are visible in light and dark mode.
10. Graph legend is readable and keyboard-accessible.

---

## 12. Acceptance criteria

### Layout

- [ ] Workspace uses two primary panes, not three competing columns.
- [ ] Case summary and primary actions are visible without scrolling.
- [ ] No candidate selected shows orientation guidance, not an empty detail wall.
- [ ] Selected candidate opens a focused inspector.
- [ ] Graph, candidates, and audit share one segmented control.

### UX

- [ ] A new reviewer can identify the next action in under 5 seconds.
- [ ] Run analysis is visually primary before processing.
- [ ] Cross-examine is clearly available inside the candidate inspector.
- [ ] Human decision controls are visually prominent.
- [ ] Export proof pack is discoverable but secondary to review.

### Accessibility

- [ ] Skip link present.
- [ ] All interactive elements keyboard accessible.
- [ ] Visible focus states present.
- [ ] Reduced motion respected.
- [ ] Status badges do not rely on color alone.
- [ ] Headings and landmarks are semantically correct.

### Quality

- [ ] Unit tests cover the new layout and inspector states.
- [ ] E2E still passes.
- [ ] No horizontal overflow at supported breakpoints.
- [ ] Dark mode remains readable.
- [ ] Build passes.

---

## 13. Implementation notes

- Use existing shadcn/base-ui components wherever possible.
- Avoid adding a new UI dependency.
- Keep the data contracts unchanged.
- Refactor UI composition, not backend behavior.
- Preserve the synthetic-data warning.
- Preserve all safety copy:
  - Human reviewer is the decision-maker
  - No automatic merges
  - Audit artifact, not a legal filing

---

## 14. Evidence Tray

### Purpose

The Evidence Tray gives reviewers immediate access to the raw evidence behind the currently selected candidate without leaving the graph.

It appears below or beside the evidence canvas and shows:

- Raw value
- Normalized value
- Source quote
- Page number
- Comparison state
- Comparison method

### Behavior

- Hidden when no candidate is selected.
- Opens automatically when a candidate is selected.
- Can be collapsed by the reviewer.
- Updates instantly when a different candidate is selected.
- Does not mutate candidate data.
- Clearly labels every value as deterministic evidence.

### Layout

```text
┌──────────────────────────────────────────┐
│ Evidence canvas                           │
├──────────────────────────────────────────┤
│ Evidence tray                             │
│ D1 ↔ D7                                  │
│ Name · DOB · Place · Passport             │
│ Raw value · Normalized · Quote · Page     │
└──────────────────────────────────────────┘
```

### Acceptance criteria

- [ ] Shows deterministic evidence for the selected candidate.
- [ ] Hides automatically when no candidate is selected.
- [ ] Can be collapsed and expanded.
- [ ] Preserves raw and normalized values.
- [ ] Displays source quote and page number.
- [ ] Updates without stale evidence when candidate changes.
- [ ] Keyboard accessible.
- [ ] No horizontal overflow on supported breakpoints.

---

## 15. Export Center

### Purpose

Group all export actions into one compact control so the workspace remains clean while exports remain discoverable.

### Contents

1. **Export proof pack**
   - Markdown download
   - JSON download
2. **Export case record**
   - JSON download
   - Markdown download

### Behavior

- Opens a popover or dropdown from the case cockpit header.
- Downloads are native browser downloads.
- Export actions are secondary to `Run analysis`.
- Clearly labels the proof pack as an audit artifact, not a legal filing.
- Does not expose secrets or signed storage URLs.

### Acceptance criteria

- [ ] All export actions are grouped in one control.
- [ ] Proof-pack Markdown and JSON are both available.
- [ ] Case-record Markdown and JSON are both available.
- [ ] Downloads are native browser downloads.
- [ ] Export Center is keyboard accessible.
- [ ] Safety copy remains visible.
- [ ] No secrets are exposed.

---

## 16. Guided Workflow Strip

### Purpose

Show the reviewer the next best action without turning the workspace into a wizard.

### Steps

1. Upload documents
2. Run analysis
3. Review candidates
4. Cross-examine
5. Record decision
6. Export proof pack

### Behavior

- Each step shows one of:
  - Done
  - Current
  - Locked
  - Optional
- The current step is visually clear but not distracting.
- Steps are informative, not blocking.
- The strip collapses gracefully on small screens.

### Acceptance criteria

- [ ] Shows all six workflow steps.
- [ ] Identifies the current next action.
- [ ] Does not block unrelated actions.
- [ ] Remains readable on mobile.
- [ ] Uses text and icons, not color alone.

### Guided workflow state inputs

- `hasUsableRun` is true only when a run is `completed` or `partial`.
- `hasCrossExamination` is true only for the selected candidate.
- `selectedCandidateHasDecision` is true only when the selected candidate has a recorded human decision.
- With no selected candidate, the strip guides the reviewer to select a candidate, not to cross-examine or decide.
