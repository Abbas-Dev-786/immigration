# Phase 3 Gate — Deterministic Normalization + Reconciliation Engine

**Date:** 16 December 2026
**Status:** ◐ in progress — static gates green in the build sandbox (28/28 state vectors, 28/28 labels reproduced); live run on the demo case pending user terminal.
**Plan:** [`plans/phase-03-normalization-reconciliation.md`](../phase-03-normalization-reconciliation.md)

---

## 1. Deliverables (all present)

### Normalization (`lib/normalization/`) — pure, no I/O
- `text.ts` — NFKC, case folding, diacritics/harakat stripping (NFD-aware), Arabic/Persian letter folding, Unicode tokenization, script detection, `normalizeNameTokens`, `arraysEqual`
- `transliteration.ts` — `transliteration_table_v1` (curated fixture vocabulary + Jalali months, post-`normalizeScript` keys), `toAsciiDigits` (Persian + Arabic-Indic digits)
- `dates.ts` — `ParsedDate` (TDD §9.2); `parseDate` (Gregorian `D MMM YYYY`, `D Month YYYY`, `DD/MM/YYYY` with ambiguity detection, `YYYY-MM-DD`, `YYYY-MM`, `YYYY`; Jalali `D <month> YYYY` via `jalaali-js@2.0.1` with round-trip check; numeric Jalali is refused, never guessed); `compareDates` (converts to a common Gregorian calendar for partial-precision checks; `date_calendar_converted`, `date_partial_compatible`, `date_partial_conflict`, …)
- `names.ts` — `compareNames` (5 ordered rules) + `levenshtein`
- `identifiers.ts` — `normalizeIdentifier`, `compareIdentifiers` (type comparability rules)
- `places.ts` — `normalizePlaceTokens` (transliterate, drop country tokens), `comparePlaces`
- `relationships.ts` — `normalizeRelationshipRole`, `compareRelationships` (same person + same role → agree; same person + different role → conflict; different person → not_comparable)
- `index.ts` — `normalizeFact` → `{ normalizedValue, normalizationMethod }` (versioned `norm_v1:*`)

### Reconciliation (`lib/reconciliation/`)
- `config.ts` — `RANKING_CONFIG_V1` (weights 35/30/20/10/5, partial 0.6, thresholds), `AttributeGroup`, `ReviewLabel`
- `compare.ts` — `compareMentions` → per-group `{ state, method, reason, factAId, factBId, pairs }`; evidence-grade filter; precedence `conflict > agree > possible_equivalent > not_comparable > missing`; name group decided by primary names when both exist (alias pairs kept in `details.pairs`)
- `score.ts` — `computeRanking` → score (1 dp), coverage (3 dp), availableWeight/Groups, conflictCount, label, `ranking_v1` breakdown; `chooseReviewLabel`
- `candidates.ts` — `generateCandidatePairs` (cross-document only, canonical `mentionAId < mentionBId`, cap 200), `buildCandidateDraft(s)`
- `persist.ts` — `ReconciliationStore` boundary + Supabase implementation; `persistReconciliation`: upsert candidates preserving `review_status`, replace evidence rows, keep/reset explanations by citation membership, delete stale candidates
- `run.ts` — real `runReconciliation(admin, caseId)` (replaces Phase 2 stub, same module boundary): load mentions+facts → write normalized values/methods → build drafts → persist
- `lib/data/mentions.ts` — `listCaseMentionsWithFacts` loader

### Tests
- `tests/fixtures/extraction-snapshot.json` — correct extraction snapshot for D1–D8 (8 mentions, 34 facts)
- `tests/unit/text-normalization.test.ts` (5)
- `tests/unit/transliteration.test.ts` (4)
- `tests/unit/dates.test.ts` (13 — incl. 1,116-point Jalaali round-trip check and partial-precision comparisons)
- `tests/unit/names.test.ts` (7)
- `tests/unit/identifiers.test.ts` (5)
- `tests/unit/places.test.ts` (5)
- `tests/unit/relationships.test.ts` (4)
- `tests/unit/scoring.test.ts` (7 — weights, renormalization, name-only insufficient, conflict override, threshold boundaries)
- `tests/unit/reconciliation-matrix.test.ts` (9 — **the gate test**, 28 pairs × 5 groups vs `answer-key.json`)
- `tests/integration/reconciliation-persist.test.ts` (6 — upsert, review-status preservation, evidence replacement, explanation keep/reset, stale deletion, conflict counting)

---

## 2. Static gate results (sandbox)

| Command | Result |
|---|---|
| `pnpm typecheck` | ✅ exit 0 |
| `pnpm lint` | ✅ 0 errors, 0 warnings |
| `pnpm test` | ✅ **19 files, 130/130 tests passed** (unit 97, integration 33) |

**Matrix test outcome (the Phase 3 definition of done):**
- 28 cross-document pairs generated in canonical order, unique
- **28/28 `expected_attribute_states` vectors reproduced (140/140 group states)**
- **28/28 `expected_review_labels_v1` reproduced**
- D7 lookalike: all 7 pairs `conflicting_evidence`
- Ground-truth same-person pairs: none flagged conflicting
- D8 conflict-bearing pairs (D2, D5, D6) → relationship `conflict` → `conflicting_evidence`; D1/D3/D4–D8 remain non-conflicting high-support hypotheses
- Deterministic: two runs produce identical drafts
- Key methods verified: D1–D2 `name_transliteration` / `date_calendar_converted` / `place_transliteration`; D1–D3 `name_exact` / `identifier_exact`; D1–D4 `name_initial_surname` / `date_partial_compatible`

Two defects caught by the tests and fixed during the phase:
1. Jalali day-precision vs Gregorian year-precision comparison compared raw years (1369 vs 1990) → now both sides are compared in a common Gregorian calendar (`gregorianParts`).
2. `stripDiacritics` missed precomposed accents (`á`) → now NFD-decomposes before stripping combining marks.

---

## 3. Pending live gate checklist (user terminal)

1. In the UI (demo case): click **Run analysis** again. D7 (if still `failed`) is retried; the 7 completed docs are skipped; reconciliation now runs for real.
   Expect run summary: 8 completed / 0 failed, **candidates 28, conflicts 10**.
2. SQL checks (Supabase SQL editor):

```sql
-- candidate distribution: expect total 28, high 11, mixed 6, insufficient 1, conflicting 10
select count(*) as candidates,
       count(*) filter (where review_label = 'high_support_needs_review') as high,
       count(*) filter (where review_label = 'mixed_evidence_needs_review') as mixed,
       count(*) filter (where review_label = 'insufficient_evidence') as insufficient,
       count(*) filter (where review_label = 'conflicting_evidence') as conflicting
from public.candidate_matches;

-- evidence rows: expect 140 (28 candidates × 5 groups)
select count(*) as evidence_rows from public.match_evidence;

-- spot check (order by score desc)
select a.filename || ' | ' || b.filename as pair, c.ranking_score, c.review_label, c.conflict_count
from public.candidate_matches c
join public.person_mentions ma on ma.id = c.mention_a_id
join public.person_mentions mb on mb.id = c.mention_b_id
join public.documents a on a.id = ma.document_id
join public.documents b on b.id = mb.document_id
order by c.ranking_score desc;

-- normalized values (raw untouched): expect D2 dob -> 1990-03-21 / norm_v1:jalali:jalaali-to-gregorian,
-- D2 place -> kabul, D4 dob -> 1990
select attribute_type, raw_value, normalized_value, normalization_method
from public.attribute_facts
where attribute_type in ('dob', 'place')
order by attribute_type, raw_value;
```

- [ ] 28 candidates / 140 evidence rows / label distribution 11-6-1-10
- [ ] Spot check: D1–D2 ≈ 81.3 `high_support_needs_review`; D1–D3 100 `high_support_needs_review`; D1–D4 69.4 `mixed_evidence_needs_review`; D3–D6 `mixed_evidence_needs_review`; D4–D6 `insufficient_evidence`; D1–D7 `conflicting_evidence` with 3 conflicts; D5–D8 `conflicting_evidence`
- [ ] `ranking_breakdown.configVersion = 'ranking_v1'`; raw values unchanged

---

## 4. Deviations from the phase document

| # | Deviation | Rationale |
|---|---|---|
| 1 | `runReconciliation` lives in `lib/reconciliation/run.ts` (same export the Phase 2 stub had) and delegates to `candidates.ts` + `persist.ts` | Keeps `lib/pipeline/run.ts` unchanged; separation of pure engine vs persistence |
| 2 | Name group state is decided by primary `name` facts when both mentions have one; alias pairs are recorded in `details.pairs` but non-decisive | Required to reproduce the answer key (D3 alias `Mariam Rahimi` vs D7 `MARIAM RAHIMI` must stay `possible_equivalent`, not `agree`) |
| 3 | `parseDate` refuses numeric dates with a `jalali` hint (`numeric_jalali_not_supported`) | TDD §9.2: never guess a calendar from numbers alone |
| 4 | Normalization modules carry `detail: Record<string, unknown>`; persistence converts to `Json` via `toJsonValue` | Keeps pure modules free of DB types while storing typed jsonb |
| 5 | `lib/data/mentions.ts` added for the case mentions+facts loader | Reusable by reconciliation (and later the candidates/export APIs) |

---

## 5. Fix log (live gate feedback)

### 16 Dec 2026 — Live run produced 43 candidates / 215 evidence rows / 30 conflicts (expected 28 / 140 / 10)

**Observed (user, live run):** 8 completed / 0 failed, but `candidate_matches = 43`,
`match_evidence = 215` (43 × 5), label split high 7 / mixed 5 / insufficient 1 /
conflicting 30.

**Diagnosis:** 43 cross-document pairs with 215 evidence rows implies **10 mentions
across 8 documents** (two documents produced a second person entry; C(10,2) − 2
same-document pairs = 43). The model had emitted extra people — e.g. a witness,
attestor or parent — despite the single-subject rule. Those extra mentions were
compared against the subject in other documents (different names/DOB/places →
conflicts), inflating candidates and conflicts.

**Fix:**
- `PROMPT_VERSION` → `extract_v2`: prompt now opens with a strict **subject rule**
  (exactly one person entry; explicit list of people who must not become entries —
  parents, witnesses, attestors, signatories; statement/attestation subject
  clarified; fallback: person with the most identity attributes).
- Deterministic **primary-subject guard** in `postValidateExtraction`
  (`selectPrimaryMention`): if multiple people are returned, keep the one with the
  most evidence-grade facts (tie-break: has a `name` fact, then earliest). Logged
  as `[extraction] selected primary mention {documentId, kept, droppedCount}`.
- UI: **Reprocess completed documents** checkbox in the analysis card
  (`force_reprocess: true`) so prompt/schema changes can be re-applied to all docs.
- Tests: `extraction-schema.test.ts` now 12 tests (primary-subject selection,
  dedupe, null tolerance). Suite: **19 files, 131/131**; typecheck + lint clean.

**Re-verification (user):**
1. Optional diagnostic (shows which docs had extra mentions):
   `select d.filename, m.mention_key, m.display_name, m.role_in_document, count(f.id) as facts from public.person_mentions m join public.documents d on d.id = m.document_id left join public.attribute_facts f on f.person_mention_id = m.id group by 1,2,3,4 order by 1,2;`
2. Tick **Reprocess completed documents** → **Run analysis** (re-extracts all 8 docs
   with `extract_v2`; old mentions/candidates are replaced).
3. Expect: 8 mentions (one per doc), **28 candidates, 140 evidence rows**, split
   high 11 / mixed 6 / insufficient 1 / conflicting 10.

---

## 6. Fix log #2 — 15 conflicting labels after reprocess (expected 10)

**Observed (user, live SQL):** 28 candidates / 140 evidence rows (8 mentions ✓),
but split high 7 / mixed 5 / insufficient 1 / conflicting 15. All five unexpected
conflicts were `place=conflict (place_no_match)` on D3 × {D1, D2, D5, D6, D8}.

**Diagnosis (from the live fact dump):** D3 (previous application) extracted two
`place` facts: `Kabul, Afghanistan` (place of birth) **and**
`Kart-e-Char, District 3, Kabul` (residential address). Comparing the address
tokens against `KABUL` produced `place_no_match`; conflict precedence then
overrode the agreeing `Kabul` pair in the group. D7's extra `AFGHANISTAN` place
fact was already harmless (country token dropped → `not_comparable`).

**Fix:**
- `comparePlaces`: if one token set is a subset of the other (e.g. `kabul` ⊂
  `kart e char district 3 kabul`) → `possible_equivalent`
  (`place_component_subset`) instead of `conflict`. Agreeing pairs still win by
  precedence, so D3's place group is `agree` again.
- `PROMPT_VERSION` → `extract_v3`: `place` = place of birth only; residential
  addresses, routes and travel destinations must not be extracted as place facts.
- New fixture `tests/fixtures/extraction-snapshot-live.json` reproduces the real
  live extraction (surname-first name order, D3 address place fact, D7 country
  place fact, raw relationship values). The matrix test now runs **both**
  snapshots through all 28 pairs against the answer key, plus two targeted
  regression tests for the address/country place facts.
- Suite: **19 files, 144/144 tests**; typecheck + lint clean.

**Re-verification (user):** no reprocess needed — click **Run analysis** (8
completed docs are skipped; reconciliation re-runs on the existing facts with the
new place rule). Expect **28 candidates / 140 evidence rows / high 11 · mixed 6 ·
insufficient 1 · conflicting 10**. Optionally tick **Reprocess completed
documents** later to also drop the address fact at extraction time (`extract_v3`).

---

## 7. Live gate closure (16 Dec 2026)

After the place-subset fix, the live re-run produced:

| candidates | high | mixed | insufficient | conflicting |
|---|---|---|---|---|
| 28 | 11 | 6 | 1 | 10 |

UI summary: *Run completed in 20.5 s — 8 completed, 0 failed · Candidates 28 · Conflicts 10*.
This matches `fixtures/answer-key.json` exactly. **Phase 3: DONE.**
