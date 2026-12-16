# Phase 5 — Evaluation, Benchmark & Demo Polish

**Status:** ☐ pending
**Est. effort:** ~3 h
**Depends on:** Phase 4 gate (G4) passed
**Skills to load first:** `web-design-guidelines`, `superpowers:verification-before-completion`
**Requirements covered:** PRD §10 (analytics/evaluation metrics), §16 (evaluation tests), §18 (demo narrative); TDD §7.6 (sequential vs concurrent benchmark), §16 (evaluation), §18; hackathon "honest evidence" rule

---

## 1. Goal

Replace claims with measurements:

1. `pnpm eval` runs the real pipeline on the 8 fixture documents and scores it
   against `fixtures/answer-key.json` → `plans/evidence/eval-report.json`.
2. `pnpm bench` measures real **sequential vs concurrent** wall-clock latency on
   the same fixture/model/prompts → `plans/evidence/bench-report.json`.
3. The 2-minute demo is scripted, rehearsed, and the UI has no rough edges on
   the demo path.

## 2. Prerequisites

- G4 green; app runs end to end on the demo case.
- Fireworks key has budget for: 2 eval passes + 2 bench passes (≈ 32 extractions,
  0 explanations — eval/bench call extraction only).

## 3. Deliverables

### 3.1 `scripts/eval.ts` (`pnpm eval`)

Runs **in-process** (no HTTP, no DB writes): for each of the 8 fixture files →
`prepareDocumentInput` → `extractDocument` (real Fireworks) → build in-memory
mentions/facts → run `compareMentions` + `computeRanking` for all 28 pairs.
Then compares against `fixtures/answer-key.json`.

Matching rules for expected vs extracted facts (documented in the report):
- name/alias/place: token-set equality after normalization + transliteration table;
- dob: `parseDate` isoDate or precision-compatible equality;
- document_id: uppercase, strip whitespace;
- relationship: normalized role + person name via `compareNames`.

Metrics written to `plans/evidence/eval-report.json`:

| Metric | Definition |
|---|---|
| `extraction.byType[type]` | precision / recall / F1 per `attribute_type` across all docs |
| `extraction.provenanceValidRate` | facts with non-empty `source_quote` + valid `source_page` / total extracted facts |
| `extraction.unexpectedFacts` | facts extracted where `expected_absent` (e.g. D6 DOB) |
| `reconciliation.stateAccuracy` | matching group states / 140 (28 pairs × 5 groups) |
| `reconciliation.labelAccuracy` | matching review labels / 28 |
| `reconciliation.samePersonRecall` | ground-truth `same_person` pairs labelled `high_support_needs_review` or `mixed_evidence_needs_review` / 15 (D4–D6 is expected `insufficient_evidence` — report the miss honestly) |
| `reconciliation.lookalikeFalsePositiveRate` | ground-truth `different_person` pairs labelled high/mixed / 7 (target 0) |
| `reconciliation.conflictDetection` | pairs with ≥1 expected conflict group that are labelled `conflicting_evidence` / expected-conflict pairs (target 10/10) |
| `reconciliation.unresolvedHandling` | all 6 D8 pairs remain `needs_review` (never auto-accepted); conflict-bearing D8 pairs (D2, D5, D6) flagged `conflicting_evidence` |
| `meta` | model id, prompt/schema/normalization/ranking versions, run timestamps, per-doc durations, token usage |

Also print a readable summary table to stdout and exit non-zero if hard targets
fail (lookalike FPR > 0, conflict detection < expected, provenance < 100%,
label accuracy < 25/28 — thresholds recorded in the script and justified in the
gate file).

### 3.2 `scripts/bench.ts` (`pnpm bench`)

Same fixture, same model (`FIREWORKS_MODEL_ID`), same prompt v1, same
`max_tokens`. Runs `extractDocument` over the 8 docs twice:
1. sequential (`limit = 1`);
2. concurrent (`limit = MAX_CONCURRENT_DOCUMENTS`, default 4).

Writes `plans/evidence/bench-report.json`:

```json
{ "modelId": "accounts/fireworks/models/glm-5p3-flash", "promptVersion": "extract_v1",
  "documents": 8, "concurrency": 4,
  "sequential": { "wallMs": 0, "perDocument": [{ "file": "D1…", "durationMs": 0, "attempts": 1 }] },
  "concurrent": { "wallMs": 0, "perDocument": [ … ] },
  "observedSpeedup": 0.0,
  "notes": "Provider queueing, rate limits and network latency affect results; numbers are observed, not predicted." }
```

Report actual observed numbers only (TDD §7.6, hackathon honest-evidence rule).
Warm up with one tiny request before timing; do not count warmup in results.

### 3.3 Demo script — `plans/demo-script.md`

2-minute narrative from PRD §18 with exact click path, on-screen evidence to
point at, and spoken lines:

| Time | Beat | Screen | Line |
|---|---|---|---|
| 0:00–0:15 | Problem | `/cases` | "One case, eight records, inconsistent names and dates. An extractor alone can't reconcile them." |
| 0:15–0:30 | Input | Case workspace, 8 docs | Show D2 scanned Dari + Jalali DOB, D7 lookalike, D8 statement |
| 0:30–0:50 | Model contribution | Run analysis (concurrent), live status | "Pinned open-weight model via Fireworks Nexus, four documents in flight, provenance on every fact." |
| 0:50–1:20 | Reconciliation | D1–D2 candidate detail | Transliteration + calendar conversion + quotes + ranking breakdown |
| 1:20–1:40 | Safety | D1–D7 lookalike → Reject; D5–D8 → Defer | "Name similarity isn't identity; conflict surfaced, human decides." |
| 1:40–1:55 | Auditability | Audit timeline + run history + benchmark panel | Decisions with actor + timestamp; sequential vs concurrent timings |
| 1:55–2:00 | Close | — | "IdentityGraph turns inconsistent records into reviewable evidence — not automated identity decisions." |

Include a fallback plan: if live model latency spikes, pre-load the already
processed demo case; never fake results.

### 3.4 Polish pass (only after correctness gates are green — TDD §17)

- Loading skeletons, empty states ("No cases yet — create one or load the
  synthetic demo case"), error states with actionable messages.
- Keyboard/focus review using `web-design-guidelines` (labels, focus-visible,
  aria-live for run progress, contrast).
- Run-history panel shows mode, status, duration, model, concurrency for every
  run (FR-12); trigger one `sequential` run in the UI to populate it.
- README quick-start accurate to the actual scripts.
- Fix any false matches or missing provenance found by eval **before** cosmetic
  polish.

## 4. Verification & Evidence Gate (G5)

```bash
pnpm eval          # → plans/evidence/eval-report.json
pnpm bench         # → plans/evidence/bench-report.json
pnpm e2e
pnpm test
```

Gate criteria (evidence in `plans/evidence/phase-05-gate.md`):

- [ ] `eval-report.json` present with all metrics + meta versions; stdout table pasted.
- [ ] Provenance valid rate = 100%; lookalike FPR = 0/7; conflict detection = 10/10;
      unresolved handling pass; state accuracy + label accuracy recorded (targets
      and any shortfall explained honestly).
- [ ] `bench-report.json` present with real sequential & concurrent wall-clock
      times, per-doc durations, observed speedup; same model/prompt noted.
- [ ] Demo script written and rehearsed against the running app; timing ≤ 2:00.
- [ ] All tests + E2E green after polish.
- [ ] No UI copy regressions ("confidence", "verified identity").

## 5. Exit checklist

- [ ] Both scripts added to `package.json` and runnable via `pnpm eval` / `pnpm bench`
- [ ] Evidence artifacts + gate file written; status in `plans/README.md` ticked

## 6. Not in this phase

Deployment, security review, submission pack (P6).

## 7. Pitfalls

- Model output varies between runs — record each run's `meta`; do not cherry-pick
  numbers; if a metric regresses, fix the prompt/rule (with version bump) and
  re-run, noting the change.
- Keep eval/bench in-process (no DB/HTTP) so they are cheap, fast and repeatable.
- Rate limits: bench issues 16 extraction calls; respect `MODEL_MAX_RETRIES`
  and backoff; if 429s dominate, note it in the report.
- Never print or embed `answer-key.json` content into prompts.
