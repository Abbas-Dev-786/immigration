# Adversarial Identity Courtroom & Filing-Grade Proof Pack — Design

**Status:** Approved for implementation planning  
**Date:** 2026-12-17  
**Project:** IdentityGraph  
**Track:** Fireworks Ultra Fast Buildathon — Indie / Open-weight-only

---

## 1. Why this feature exists

IdentityGraph already solves a hard, real problem: it turns inconsistent immigration records into a reviewable identity evidence graph. That is valuable, but it still reads like a careful internal tool.

To win the hackathon, the product needs one unmistakable “this is possible now” moment that judges can feel in the first two minutes.

This design adds two tightly coupled capabilities:

1. **Adversarial Identity Courtroom** — two AI agents argue for and against a candidate identity match before a human reviewer decides.
2. **Filing-Grade Proof Pack** — a portable export that shows the full chain from source document → extracted fact → normalized comparison → adversarial review → human decision → audit trail.

Together they turn IdentityGraph from “a reconciliation workspace” into “a courtroom for identity claims with a filing-ready evidence pack.”

---

## 2. Approach options considered

### Option A — Single-agent explanation only

**What it does:**  
One model explains why a candidate match may or may not be correct.

**Why it was rejected:**  
It is useful but not surprising. Judges already expect “AI summary with citations.” It does not create a memorable demo moment.

### Option B — Adversarial courtroom with two model roles ✅ Chosen

**What it does:**  
Two model calls run in parallel:

- **Advocate Agent** argues that the two identity mentions may refer to the same person.
- **Prosecutor Agent** tries to break the match by surfacing conflicts, missing evidence, and unsafe assumptions.

A deterministic citation validator then rejects any argument that cites facts outside its allowed evidence set. The human reviewer remains the final judge.

**Why it was chosen:**  
It creates a dramatic, understandable demo moment. It also reinforces every safety principle the product already stands for: evidence-first, human-in-the-loop, no silent merges, no legal conclusions.

### Option C — Autonomous legal decision engine

**What it does:**  
The system would decide whether a match is correct and recommend a filing action.

**Why it was rejected:**  
It would undermine the product’s safety story, create unauthorized-practice-of-law risk, and make the demo less trustworthy.

---

## 3. Goals

### Product goals

1. Let a reviewer trigger a **cross-examination** on any candidate match.
2. Show an **Advocate argument** and a **Prosecutor argument** side by side.
3. Validate every cited fact ID against the candidate’s deterministic evidence.
4. Keep the human reviewer as the only decision-maker.
5. Export a **proof pack** that captures the full decision chain.
6. Keep the demo under two minutes.
7. Make the wow moment obvious: the Prosecutor Agent catches a lookalike identity that a name-only system might merge.

### Technical goals

1. Use two parallel Fireworks Nexus calls with the same pinned open-weight model.
2. Use structured JSON outputs for both agent roles.
3. Enforce strict citation grounding.
4. Store each cross-examination result as an append-only record.
5. Generate a downloadable Markdown or JSON proof pack.
6. Add tests for citation validation, persistence, export, and API ownership.

---

## 4. Non-goals

- No identity verification.
- No automatic merging.
- No legal advice or immigration-eligibility determination.
- No biometric matching.
- No claim that AI is a judge.
- No claim that the system predicts government outcomes.
- No real client data.
- No full case-management replacement.
- No new form-filling system.

---

## 5. User experience

### Candidate detail panel

When a reviewer selects a candidate match, they see the existing evidence comparison plus a new **Cross-examine** section.

The panel has two columns:

- **Advocate**
  - Argues why the two mentions may be the same person
  - Cites supporting facts
  - Notes open questions

- **Prosecutor**
  - Argues why the two mentions may not be the same person
  - Cites conflicts, missing evidence, and not-comparable fields
  - Notes unsafe assumptions

Each cited fact appears as a chip that shows:

- Attribute type
- Raw value
- Source quote
- Page number

The section is clearly labelled:

> **AI-generated adversarial review — not a decision.**

Below the two arguments, the existing human review controls remain unchanged:

- Accept
- Reject
- Defer

### Case workspace

The case workspace gains a new **Export proof pack** action.

Clicking it downloads a Markdown or JSON file that shows:

1. Case metadata
2. Document inventory
3. Extracted fact ledger
4. Candidate comparisons
5. Adversarial review summaries
6. Human decisions
7. Audit trail
8. Model and pipeline version metadata

The export is not a legal filing. It is an evidence audit pack.

---

## 6. Agent contract

### Advocate Agent

**Purpose:**  
Argue that the two identity mentions may refer to the same person.

**Allowed citations:**  
Only facts from comparison groups marked:

- `agree`
- `possible_equivalent`

**Output schema:**

```json
{
  "summary": "string",
  "fact_ids": ["uuid"]
}
```

### Prosecutor Agent

**Purpose:**  
Argue that the two identity mentions may not refer to the same person.

**Allowed citations:**  
Only facts from comparison groups marked:

- `conflict`
- `missing`
- `not_comparable`

**Output schema:**

```json
{
  "summary": "string",
  "fact_ids": ["uuid"]
}
```

### Deterministic validator

The validator rejects an argument when:

- It cites an unknown fact ID.
- The Advocate cites a conflicting, missing, or not-comparable fact.
- The Prosecutor cites an agree or possible-equivalent fact.
- The summary is empty or exceeds the allowed length.
- The fact ID list is malformed.

When validation fails, the result is marked `rejected` and the deterministic evidence remains authoritative.

---

## 7. Data model

Add an append-only `cross_examinations` table.

```sql
create table public.cross_examinations (
  id uuid primary key default gen_random_uuid(),
  candidate_match_id uuid not null references public.candidate_matches(id) on delete cascade,
  status text not null check (status in ('valid', 'rejected', 'not_generated')),
  advocate_summary text not null,
  prosecutor_summary text not null,
  advocate_fact_ids text[] not null default '{}',
  prosecutor_fact_ids text[] not null default '{}',
  generated_at timestamptz not null default now(),
  model_id text not null,
  prompt_version text not null,
  schema_version text not null
);
```

Why a separate table:

- The original candidate result remains immutable.
- Each cross-examination is append-only.
- The proof pack can show the latest cross-examination without mutating the candidate.
- Future versions can compare multiple cross-examinations over time.

---

## 8. API contract

### `POST /api/candidates/[candidateId]/cross-examine`

**Request:** no body.

**Response:**

```json
{
  "crossExamination": {
    "id": "uuid",
    "candidateId": "uuid",
    "status": "valid",
    "advocateSummary": "…",
    "prosecutorSummary": "…",
    "advocateFactIds": ["uuid"],
    "prosecutorFactIds": ["uuid"],
    "generatedAt": "2026-12-17T00:00:00.000Z"
  }
}
```

**Behavior:**

1. Verify the user owns the case.
2. Load the candidate and its deterministic evidence.
3. Run Advocate and Prosecutor model calls in parallel.
4. Validate both outputs.
5. Persist the result.
6. Return the cross-examination.

### `GET /api/cases/[caseId]/proof-pack?format=md|json`

**Response:** downloadable Markdown or JSON proof pack.

**Behavior:**

1. Verify the user owns the case.
2. Load documents, mentions, facts, candidates, cross-examinations, review events, audit, and runs.
3. Build the proof pack.
4. Return it as a file download.

---

## 9. Proof pack contract

The proof pack must answer, in one document:

1. **What documents were reviewed?**
2. **What facts were extracted from each?**
3. **What was the raw value and normalized value?**
4. **Where did each fact come from?**
5. **What comparisons were made?**
6. **What did the Advocate argue?**
7. **What did the Prosecutor argue?**
8. **What did the human reviewer decide?**
9. **When was each decision made?**
10. **Which model and pipeline versions produced the result?**

The Markdown export should be readable by a human. The JSON export should be machine-readable for later integrations.

---

## 10. Safety principles

1. The human reviewer is the judge.
2. The Advocate and Prosecutor are labelled AI-generated.
3. Every claim must cite a real extracted fact.
4. Unknown citations are rejected.
5. No automatic merge occurs.
6. No legal advice is given.
7. The proof pack is an audit artifact, not a legal filing.
8. The system never claims identity verification.
9. The demo uses synthetic data only.

---

## 11. Demo moment

The wow moment is:

1. Select the D1 ↔ D7 candidate.
2. Click **Cross-examine**.
3. The Prosecutor Agent says something like:

   > “Objection. The passport numbers differ, the dates of birth differ by one year, and the places of birth conflict. This may be a lookalike rather than the same person.”

4. The UI shows the exact page and quote for each conflicting fact.
5. The human reviewer clicks **Reject**.
6. The audit trail updates.
7. The proof pack export shows the full chain.

That is the moment judges should remember.

---

## 12. Acceptance criteria

### A. Cross-examination

- [ ] A reviewer can trigger cross-examination on any candidate.
- [ ] Advocate and Prosecutor arguments appear side by side.
- [ ] Each argument only cites facts from its allowed evidence set.
- [ ] Invalid citations are rejected and shown as such.
- [ ] The human review controls remain unchanged.
- [ ] The result is stored append-only.
- [ ] The API rejects non-owners.

### B. Proof pack

- [ ] A reviewer can export the proof pack as Markdown or JSON.
- [ ] The export includes source documents, raw facts, normalized values, comparisons, adversarial summaries, human decisions, audit, and model metadata.
- [ ] The export contains no secrets.
- [ ] The export is clearly labelled as an audit artifact, not a legal filing.
- [ ] The export is deterministic for the same case state.

### C. Demo

- [ ] The full demo fits in two minutes.
- [ ] The wow moment is clear.
- [ ] The speaker explains that the human remains the judge.
- [ ] The demo uses synthetic data only.

---

## 13. Out of scope for this iteration

- Form filling.
- Automatic filing.
- Legal advice.
- Immigration eligibility prediction.
- Cross-jurisdiction country packs.
- Enterprise access control.
- Full PDF generation.
- Multi-tenant sharing.
- Automated deadline tracking.

---

## 14. Implementation notes

- Reuse the existing `chatJson` Fireworks adapter.
- Reuse the existing evidence and candidate loading logic.
- Add a new grounding validator rather than overloading the explanation validator.
- Keep the two model calls parallel to preserve the existing latency story.
- Keep the proof pack pure and testable.
- Do not mutate the original candidate row when cross-examining.
