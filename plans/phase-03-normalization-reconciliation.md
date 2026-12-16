# Phase 3 — Deterministic Normalization + Reconciliation Engine

**Status:** ☐ pending
**Est. effort:** ~4 h
**Depends on:** Phase 2 gate (G2) passed
**Skills to load first:** `superpowers:test-driven-development`, `superpowers:verification-before-completion`, `vitest`
**Requirements covered:** FR-04 (normalization), FR-05 (candidate generation), FR-06 (comparison + ranking), TDD §9, §10, §16

---

## 1. Goal

Turn extracted facts into deterministic, reproducible evidence: normalized
values (without touching raw values), attribute-level comparison states for every
cross-document mention pair, a transparent ranking score + review label, and
persisted `candidate_matches` + `match_evidence`. **No model calls happen in this
phase.** Given the same facts and config, output is byte-for-byte reproducible.

Definition of done for the engine: a snapshot of correct extraction for the 8
fixture documents (`tests/fixtures/extraction-snapshot.json`) run through the
engine reproduces **all 28 `expected_attribute_states`** and **all 28
`expected_review_labels_v1`** in `fixtures/answer-key.json`.

## 2. Prerequisites

- G2 green: mentions + facts persisted for the demo case with provenance.
- `jalaali-js` installed.
- `tests/fixtures/extraction-snapshot.json` authored: the extraction schema
  output for D1–D8 built from `answer-key.json` `expected_facts` (test-only
  fixture; never sent to a model, never loaded at runtime).

## 3. Deliverables

### 3.1 Normalization modules (`lib/normalization/`) — Contracts §4

| File | Functions |
|---|---|
| `text.ts` | `normalizeUnicode` (NFKC), `foldCase`, `stripDiacritics` (combining marks + Arabic harakat), `normalizeScript` (`ي→ی`, `ك→ک`, `ة→ه`, `ۀ→ه`, `ؤ→و`, `أ|إ|آ→ا`, `ى→ی`), `normalizeWhitespace`, `tokenize` (`/[\p{L}\p{N}]+/gu`), `normalizeNameTokens(raw)` → `{ raw, normalized, tokens, script }` |
| `transliteration.ts` | `TRANSLITERATION_VERSION="transliteration_table_v1"`; curated map per Contracts §4.2; `transliterateToken(token)`, `transliterateTokens(tokens)` → `{ tokens, changed }`; `toAsciiDigits(s)` (Persian ۰–۹ → 0–9) |
| `dates.ts` | `ParsedDate` type (TDD §9.2); `parseDate(raw, hint?)` (Gregorian `D MMM YYYY` / `D Month YYYY` / `DD/MM/YYYY` (ambiguous when both ≤ 12) / `YYYY-MM-DD` / `YYYY`; Jalali `D <PersianMonth> YYYY` with Persian or ASCII digits via `jalaali-js` + round-trip validation); `compareDates(a, b)` per Contracts §4.3 |
| `names.ts` | `compareNames(a, b)` with the 5 ordered rules (`name_exact`, `name_transliteration`, `name_initial_surname`, `name_fuzzy_variant`, `name_no_match`); Levenshtein helper |
| `identifiers.ts` | `normalizeIdentifier(raw)`; `compareIdentifiers({raw, type} a, b)` per Contracts §4.5 (`agree`, `conflict`, `not_comparable`) |
| `places.ts` | `normalizePlaceTokens(raw)` (tokenize + transliterate + drop `afghanistan`); `comparePlaces(a, b)` per Contracts §4.6 |
| `relationships.ts` | `normalizeRelationshipRole(raw)`; `compareRelationships(a, b)` per Contracts §4.7 |
| `index.ts` | `normalizeFact(fact)` → `{ normalizedValue, normalizationMethod }` for storage; re-exports |

Rules that must hold (PRD FR-04 acceptance): raw values immutable; normalized
values record method + version; unsupported/ambiguous calendar → not normalized
(never guessed); conversions reproducible in unit tests.

### 3.2 Reconciliation modules (`lib/reconciliation/`) — Contracts §5

| File | Functions |
|---|---|
| `config.ts` | `RANKING_CONFIG_V1` exactly as Contracts §5 (weights 35/30/20/10/5, partial 0.6, thresholds, label constants) + types |
| `compare.ts` | `compareMentions(mentionA + factsA, mentionB + factsB)` → `{ groups: Record<Group, GroupResult>, conflictCount, availableGroups, availableWeight }`; filters facts with `isEvidenceGrade`; evaluates all cross fact pairs per group; precedence `conflict > agree > possible_equivalent > not_comparable > missing`; keeps representative fact IDs + `details.pairs[]` |
| `score.ts` | `computeRanking(comparison, config = RANKING_CONFIG_V1)` → `{ score, coverage, availableWeight, availableGroups, conflictCount, label, breakdown }` per Contracts §5 formula + label order |
| `candidates.ts` | `generateCandidatePairs(mentions, maxPairs = MAX_PAIRS_PER_CASE)` (cross-document only, canonical order `mention_a_id < mention_b_id`, deterministic); `runReconciliation(admin, caseId)` (replaces the P2 stub): load mentions+facts → `normalizeFact` update `normalized_value`/`normalization_method` on facts → for each pair compare + score → **upsert** `candidate_matches` on `(case_id, mention_a_id, mention_b_id)` preserving `review_status`, reset explanation if cited fact IDs no longer belong → replace `match_evidence` rows (one per group with representative `fact_a_id`/`fact_b_id`, `comparison_method`, `details`) → delete candidates whose mention pair no longer exists → return `{ candidates, conflicts }` |

`match_evidence.details` shape (stored + shown in UI):

```json
{ "method": "name_transliteration", "reason": "Tokens match after transliteration table v1",
  "pairs": [{ "fact_a_id": "…", "fact_b_id": "…", "status": "possible_equivalent",
              "method": "name_transliteration", "detail": { "tokensA": ["maryam","rahimi"], "tokensB": ["maryam","rahimi"] } }] }
```

### 3.3 Tests (write first where practical)

- `tests/unit/text-normalization.test.ts` — Unicode/case/punctuation/diacritics/
  script normalization; tokenization of `M RAHIMI`, `Kabul, Afghanistan`,
  `مریم رحیمی`.
- `tests/unit/transliteration.test.ts` — table lookups; Persian digits.
- `tests/unit/dates.test.ts` — anchor vector `۱ فروردین ۱۳۶۹` → `1990-03-21`;
  `1 Farvardin 1369` → same; `1369-01-02` → `1990-03-22`; `1370-01-01` →
  `1991-03-21`; round-trip identity `gregorianToJalaali(jalaaliToGregorian(d))`
  over 400 sample dates; `21 MAR 1990`, `21 March 1990`, `21/03/1990`,
  `21/04/1990` → `ambiguous`, `1990` → year precision, `13/13/1990` → invalid;
  partial comparisons (year vs day compatible → `possible_equivalent`; 1990 vs
  1991 → `conflict`; year vs year equal → `agree`); unknown calendar → `not_comparable`.
- `tests/unit/names.test.ts` — all five rules: `MARYAM RAHIMI` = `Maryam Rahimi`
  (`agree`); `مریم رحیمی` vs `Maryam Rahimi` (`possible_equivalent` /
  `name_transliteration`); `M RAHIMI` vs `Maryam Rahimi`
  (`possible_equivalent` / `name_initial_surname`); `Mariam Rahimi` vs `Maryam
  Rahimi` and `Maryam Rahimee` vs `Maryam Rahimi` (`possible_equivalent` /
  `name_fuzzy_variant`); `Ali Ahmadi` vs `Maryam Rahimi` (`conflict`).
- `tests/unit/identifiers.test.ts` — `P1234567` vs `P1234567` agree; vs
  `P7654321` conflict; passport vs national_id → `not_comparable`.
- `tests/unit/places.test.ts` — `KABUL` vs `کابل` agree (`place_transliteration`);
  `KABUL` vs `HERAT` conflict; `Kabul, Afghanistan` vs `Kabul` agree.
- `tests/unit/relationships.test.ts` — father+Ahmad vs father+احمد رحیمی agree;
  father vs sibling same person → conflict; different person → not_comparable.
- `tests/unit/scoring.test.ts` — score math for a synthetic vector; boundary
  labels at 70/40, coverage 0.5/0.35, availableGroups 1 → `insufficient_evidence`;
  conflict always `conflicting_evidence`; breakdown shape.
- `tests/unit/reconciliation-matrix.test.ts` — **the gate test**: snapshot →
  28 pairs → assert every group state equals `answer-key.json`
  `expected_attribute_states`; assert every label equals
  `expected_review_labels_v1`; assert conflict pairs set; assert canonical
  ordering + uniqueness; assert deterministic (run twice → deep-equal).
- `tests/integration/reconciliation-persist.test.ts` — with an in-memory fake
  repo (same interface as admin calls): upsert preserves `review_status`,
  evidence replaced not duplicated, candidates for vanished pairs deleted,
  invalidated explanations reset.

## 4. Implementation order

1. Snapshot fixture `tests/fixtures/extraction-snapshot.json` from the answer key.
2. `text.ts` → `transliteration.ts` → `dates.ts` → `names.ts` → `identifiers.ts`
   → `places.ts` → `relationships.ts` with their unit tests (TDD).
3. `config.ts` → `score.ts` + tests → `compare.ts` → matrix test red → green.
4. `candidates.ts` + `runReconciliation`; swap out the P2 stub in
   `lib/pipeline/run.ts`.
5. Integration persistence test; live demo run; inspect candidate counts/labels
   in DB; gate file.

## 5. Verification & Evidence Gate (G3)

```bash
pnpm typecheck
pnpm test:unit                    # includes the 28-pair matrix
pnpm test:integration
pnpm dev                          # Run analysis on the demo case (concurrent)
```

Gate criteria (evidence in `plans/evidence/phase-03-gate.md`):

- [ ] All unit suites green; matrix test reports **28/28 states, 28/28 labels**.
- [ ] `jalaali-js` anchor + round-trip tests green.
- [ ] Live demo run: `GET /api/cases/:id/candidates` returns 28 candidates.
- [ ] Spot checks: D1–D2 `high_support_needs_review` (~81.3), D1–D3
      `high_support_needs_review` (100), D1–D4 `mixed_evidence_needs_review`
      (~69.4), D3–D6 `mixed_evidence_needs_review`, D4–D6
      `insufficient_evidence`, D1–D7 `conflicting_evidence` (3 conflicts),
      D5–D8 `conflicting_evidence` (relationship conflict), D7 pairs all
      `conflicting_evidence`.
- [ ] 28 candidate rows, ~140 evidence rows; every evidence row has
      `comparison_method` + `details`; `ranking_breakdown.configVersion = "ranking_v1"`.
- [ ] Re-running reconciliation keeps `review_status` unchanged (verify with one
      manual review row or fake-repo test).
- [ ] Raw values untouched: `SELECT raw_value` still matches original script/digits.

## 6. Exit checklist

- [ ] Every module is pure (no I/O, no `Date.now` inside comparison logic)
- [ ] Config version constant stored in breakdown; normalization methods carry
      version strings
- [ ] No model calls in this phase's code paths
- [ ] Gate file written; status in `plans/README.md` ticked

## 7. Not in this phase

Explanation model calls + citation grounding (P4), graph/UI panels (P4), eval
metrics/benchmark (P5).

## 8. Pitfalls

- `jalaali-js` API: `jalaaliToGregorian(jy, jm, jd)` returns `{ gy, gm, gd }`;
  `gregorianToJalaali(gy, gm, gd)` returns `{ jy, jm, jd }` — pin version, test
  round-trips; never hand-roll conversion.
- Persian digits and ZWNJ (`\u200c`) appear in raw values — normalize for
  matching only; keep `raw_value` exact.
- Don't let fuzzy rules overreach: `Mariam` vs `Maryam` is distance 1, but
  unrelated short tokens must not match; keep length gates (≥4 / ≥6).
- Missing ≠ conflict (PRD FR-06): absent DOB contributes 0 and is excluded from
  `availableWeight`; never counts as a conflict.
- Name-only matches must stay `insufficient_evidence` (PRD FR-05): enforce via
  `availableGroups < 2`.
- Group precedence `conflict > agree > possible_equivalent > not_comparable >
  missing` — verify with alias cases (D3 alias vs D1 name).
- Canonical mention ordering (`mention_a_id < mention_b_id`) is enforced by a DB
  check constraint — sort UUIDs lexically before insert.
- `runReconciliation` must be safe to call repeatedly (idempotent upsert).
