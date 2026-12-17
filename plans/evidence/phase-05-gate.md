# Phase 5 Gate — Evaluation, Benchmark & Demo Polish

**Date:** 17 December 2026
**Status:** ◐ in progress — static gates green; live `pnpm eval` and `pnpm bench` pending user terminal.
**Plan:** [`plans/phase-05-evaluation-benchmark-demo.md`](../phase-05-evaluation-benchmark-demo.md)

---

## 1. Deliverables (all present)

- `scripts/lib/eval-metrics.ts` — pure metric engine:
  - `buildComparisonMentionsFromExtractions` (validated extractions → comparison mentions with deterministic fact IDs)
  - `factMatchesExpected` (normalization-aware matching: token sets + transliteration, date conversion, identifier normalization, relationship role + name)
  - `computeExtractionMetrics` (per-type precision/recall/F1, provenance valid rate, unexpected facts, missing documents)
  - `computeReconciliationMetrics` (state accuracy 140, label accuracy 28, same-person recall, lookalike false-positive rate, conflict detection, unresolved handling)
- `scripts/eval.ts` (`pnpm eval`) — runs the real pipeline in-process on the 8 fixtures (real Fireworks extraction, in-memory reconciliation), prints a summary table, writes `plans/evidence/eval-report.json`, exits non-zero on hard-target failure (extraction failure, provenance < 100%, unexpected facts, lookalike false positive, conflict-detection miss, label accuracy < 25/28, unresolved handling).
- `scripts/bench.ts` (`pnpm bench`) — warm-up call, then the same 8 fixtures sequentially (limit 1) and concurrently (`MAX_CONCURRENT_DOCUMENTS`, 4); measures wall-clock + per-document durations/tokens; writes `plans/evidence/bench-report.json`; prints sequential ms, concurrent ms, observed speedup.
- `plans/demo-script.md` — 2-minute beat sheet (time · beat · screen · spoken line), pre-demo checklist, things to point at, fallback plan, what not to say, optional eval extension.
- `tests/unit/eval-metrics.test.ts` (7 tests) — metrics verified against both snapshots.
- `package.json`: `eval`, `bench` scripts.
- Polish already in place from earlier phases: empty states (cases list, candidates table, graph, detail placeholder), live `aria-live` progress, actionable errors, synthetic banner, labelled AI summary, conflict alerts.

---

## 2. Static gate results (sandbox)

| Command | Result |
|---|---|
| `pnpm typecheck` | ✅ exit 0 |
| `pnpm lint` | ✅ 0 errors, 0 warnings |
| `pnpm test` | ✅ **25 files, 175/175 tests passed** (new: eval-metrics 7) |

`tests/unit/eval-metrics.test.ts` proves the metric engine:
- Answer-key snapshot: state accuracy **140/140**, label accuracy **28/28**, same-person recall **14/15** (expected miss `D4|D6` = `insufficient_evidence` by design), lookalike false positives **0/7**, conflict detection **10/10**, unresolved handling **3/3 flagged, 0 auto-accepted**.
- Live-variance snapshot: identical reconciliation metrics; extraction **full recall** on all types, `place` precision **7/9 = 0.778** (D3 address + D7 country facts are extra but harmless), provenance valid rate **1.0**, unexpected facts **0**.
- Missing-document and unexpected-fact detection verified with synthetic mutations.

---

## 3. Pending live gate (user terminal)

```bash
pnpm eval     # → plans/evidence/eval-report.json   (8 real extractions, ~30–60 s)
pnpm bench    # → plans/evidence/bench-report.json  (1 warm-up + 16 real extractions, ~1–2 min)
```

Gate criteria:
- [ ] `eval-report.json` exists with all metrics + meta versions; `EVAL_TARGETS=PASS`
- [ ] Provenance valid rate = 1.0; lookalike false positives = 0/7; conflict detection = 10/10; unresolved handling pass; state accuracy + label accuracy recorded (targets: label ≥ 25/28; expected 28/28)
- [ ] `bench-report.json` exists with real sequential & concurrent wall-clock times, per-doc durations, observed speedup; same model/prompt noted
- [ ] `plans/demo-script.md` rehearsed against the running app; timing ≤ 2:00
- [ ] `pnpm e2e` still green after Phase 5 changes

Paste the `pnpm eval` and `pnpm bench` summaries (or the JSON files) — the gate closes on real numbers.

---

## 4. Deviations from the phase document

| # | Deviation | Rationale |
|---|---|---|
| 1 | Metric computation extracted to `scripts/lib/eval-metrics.ts` (pure, unit-tested) instead of living inside `scripts/eval.ts` | Lets the metric engine be verified offline against both snapshots (175-test suite) while `eval.ts` stays a thin orchestration script |
| 2 | `scripts/bench.ts` warms up with one extraction of D4 (smallest fixture) before timing | Avoids cold-start skew; warm-up is excluded from both modes |
| 3 | Extraction metrics matching is normalization-aware (token sets + transliteration, date conversion, identifier normalization, role + name) | Raw string equality would penalise correct answers written in a different script/format (e.g. `RAHIMI, MARYAM` vs `MARYAM RAHIMI`) |
| 4 | Eval prints per-type table and hard-target failures; `place` precision may be < 1 on live runs if the model emits extra address/country place facts | Honest reporting — extra facts are counted as extracted-but-unmatched rather than hidden |

---

## 5. Live gate results (17 Dec 2026)

`pnpm eval` — **EVAL_TARGETS=PASS** (29.8 s; 8/8 extractions, 1 attempt each):

| type | expected | extracted | matched | precision | recall | f1 |
|---|---:|---:|---:|---:|---:|---:|
| name | 8 | 8 | 8 | 100.0% | 100.0% | 1.000 |
| alias | 2 | 2 | 2 | 100.0% | 100.0% | 1.000 |
| dob | 7 | 7 | 7 | 100.0% | 100.0% | 1.000 |
| document_id | 5 | 5 | 5 | 100.0% | 100.0% | 1.000 |
| place | 7 | 7 | 7 | 100.0% | 100.0% | 1.000 |
| relationship | 5 | 5 | 5 | 100.0% | 100.0% | 1.000 |

- provenance valid rate **100.0%** · unexpected facts **0**
- state accuracy **140/140 (100%)** · label accuracy **28/28 (100%)**
- same-person recall **14/15 (93.3%)** — expected miss `D4|D6` (`insufficient_evidence` by design)
- lookalike false positives **0/7** · conflict detection **10/10**
- unresolved handling: conflict-bearing flagged **3/3**, auto-accepted **0**
- Report: `plans/evidence/eval-report.json`

`pnpm bench` — **BENCH=PASS** (same fixture, same pinned model, same prompt; warm-up excluded):

| mode | wall time | notes |
|---|---:|---|
| sequential (limit 1) | **29,646 ms** | per-doc 3,063–5,364 ms |
| concurrent (limit 4) | **9,995 ms** | per-doc 2,985–6,633 ms; 2 waves of 4 |
| observed speedup | **2.97×** | measured, not predicted |

- Report: `plans/evidence/bench-report.json`
- All 16 timed extractions succeeded on the first attempt (1 attempt each).

**Phase 5: DONE** (eval 100% extraction + 28/28 labels, lookalike FP 0/7; benchmark 2.97× observed).
