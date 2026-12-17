# Hackathon Submission Checklist

**Event:** Fireworks Ultra Fast Buildathon (Indie track)
**Deadline:** Sun 20 Dec 2026, 11:59 PM PST = **Mon 21 Dec 2026, 1:29 PM IST**
**Model option:** Fireworks-hosted **open-weight-only** — pinned `accounts/fireworks/models/glm-5p3-flash` (no router, no closed fallback)
**Coding agent:** Codex (OpenAI)
**Track:** Indie — solo/team as registered

---

## 1. Public GitHub repository

- [ ] Repo is public and contains `README.md`, `docs/`, `plans/`, `fixtures/`, `supabase/`, `scripts/`, `tests/`, `app/`, `components/`, and `lib/`.
- [x] No secrets committed: `.env` absent from history (`git log --all -- .env` empty); `.env.example` has placeholders only.
- [x] `pnpm-lock.yaml` committed; `@supabase/supabase-js` / `@supabase/ssr` pinned (exact versions).
- [x] `fixtures/answer-key.json` note: kept for evaluation transparency; **never** imported by app runtime code.
- [x] `supabase/migrations/0004_cross_examinations.sql` is present and defines the append-only `cross_examinations` table.
- [ ] `pnpm install && pnpm typecheck && pnpm test && pnpm build` succeeds from a clean clone with a fresh `.env`.
- [ ] Latest commits pushed.

## 2. Demo video (HackerSquad)

- [ ] Recording targets **1:50**, follows the exact `plans/demo-script.md` beat order, and remains under the **2:00** hard ceiling.
- [ ] **Human speaker**; no AI voiceover.
- [ ] Shows real application behavior and no mocked or fabricated results.
- [ ] Shows the synthetic-data warning banner before loading documents.
- [ ] Shows all eight synthetic documents being loaded/represented as the uploaded packet.
- [ ] Shows the concurrent extraction run and the pinned Fireworks Nexus model ID in run history.
- [ ] Opens `D1 ↔ D7` and shows the deterministic DOB, place, and passport conflicts.
- [ ] Clicks **Cross-examine** and shows the Advocate/Prosecutor panel, cited-fact chips, AI-generated label, and human-reviewer boundary.
- [ ] Shows the Prosecutor focusing on the lookalike conflict when generation succeeds; if generation fails, shows the honest rejected/not-generated state.
- [ ] Shows the human reviewer—not the AI—rejecting the link with a note.
- [ ] Clicks **Export proof pack** and shows the downloaded Markdown audit artifact.
- [ ] Shows the proof-pack chain: source → fact → comparison → AI argument → human decision → audit.
- [ ] Shows the in-app audit timeline with reviewer, timestamp, and note.
- [ ] Ends with the safety line: “not an automated identity decision.”
- [ ] Uploaded to HackerSquad in the required format before the deadline.

## 3. Builder, track & model option

- [ ] Track: Indie.
- [ ] Coding agent: Codex (OpenAI).
- [ ] Model option: Fireworks-hosted open-weight-only; model `accounts/fireworks/models/glm-5p3-flash` stated in the submission and README.
- [ ] No router, closed-model fallback, or automatic model substitution appears in the demo.
- [ ] Project overview / description uses README + `docs/01-project-overview.md` and describes both the Adversarial Identity Courtroom and Filing-Grade Proof Pack.

## 4. Private Nexus usage proof

- [ ] Redacted Fireworks/Nexus dashboard screenshot showing model usage/spend during the build window (16–20 Dec 2026).
- [ ] Screenshot remains private—not committed to the public repository.
- [ ] Nexus activity is visibly connected to the project: concurrent document extraction, grounded explanations, and the two-call Advocate/Prosecutor cross-examination.
- [ ] Any cost or savings figure is platform-provided or measured; clearly distinguish measured values from estimates and do not fabricate a number.
- [ ] If quoting performance, use only the existing `plans/evidence/eval-report.json` and `plans/evidence/bench-report.json` values.

## 5. End-to-end functional proof

- [ ] Fresh signup works.
- [ ] Synthetic demo case loads exactly eight documents.
- [ ] Concurrent analysis completes on the pinned model.
- [ ] `D1 ↔ D7` opens and displays deterministic lookalike conflicts.
- [ ] **Cross-examine** returns a record with status, summaries when valid, cited fact IDs, model ID, prompt version, and schema version.
- [ ] A citation-invalid or failed model result is handled honestly as `rejected` / `not_generated`, with the deterministic comparison still visible.
- [ ] The human **Reject** action updates review state and creates an audit event.
- [ ] **Export proof pack** downloads a Markdown artifact through the owner-only API.
- [ ] `format=json` also downloads a machine-readable proof pack.
- [ ] A foreign case or candidate remains inaccessible (`404`, matching the RLS resource-disclosure pattern).
- [ ] No candidate row is mutated by cross-examination; records remain append-only.

## 6. Final verification before submitting

- [x] `supabase/migrations/0002_single_running_run.sql` applied.
- [x] `supabase/migrations/0003_harden_rls_auto_enable.sql` applied; advisor rerun shows only the Free-plan `auth_leaked_password_protection` accepted-risk warning.
- [ ] `supabase/migrations/0004_cross_examinations.sql` applied to the demo Supabase project.
- [x] `pnpm typecheck` passes.
- [x] `pnpm test` passes — 35 files, 224 tests.
- [x] `pnpm build` passes — uses Next.js 16’s supported `next build --webpack` production build.
- [x] Build wording in `README.md` documents that the local default Turbopack build is blocked by the sandbox’s local port-binding restriction.
- [ ] Vercel deployment is live with server-only `FIREWORKS_API_KEY` and `SUPABASE_SECRET_KEY`; production smoke passes signup → load demo → run → cross-examine → reject → export.
- [ ] `plans/evidence/eval-report.json` and `plans/evidence/bench-report.json` are present.
- [ ] Optional live E2E (`pnpm e2e`) is green when a real Supabase + Fireworks environment is available.
- [ ] Demo rehearsal is timed, targets 1:50, and remains under the 2:00 hard ceiling, including the extraction fallback and proof-pack download.
- [ ] Nexus screenshot and usage note are ready for the private submission field.
- [ ] Re-read the current hackathon rules page and submit before the deadline.
