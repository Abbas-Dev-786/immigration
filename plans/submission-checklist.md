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
- [ ] Shows the two-pane **Case Cockpit**: cockpit header counts, guided workflow strip, **Evidence Canvas** (Graph / Candidates / Audit) and **Candidate Inspector**.
- [ ] Shows all eight synthetic documents being loaded/represented as the uploaded packet.
- [ ] Shows the concurrent extraction run and the pinned Fireworks Nexus model ID in run history.
- [ ] Opens `D1 ↔ D7` and shows the deterministic DOB, place, and passport conflicts.
- [ ] Clicks **Cross-examine** and shows the **Courtroom Spotlight**: Advocate/Prosecutor argument cards, **Cited deterministic facts** cards (attribute, raw value, quote, page), AI-generated label, and human-reviewer boundary.
- [ ] Shows the **Evidence Tray** with deterministic fields (raw value, normalized value, source quote, page, comparison state, method) for the selected link.
- [ ] Shows the Prosecutor focusing on the lookalike conflict when generation succeeds; if generation fails, shows the honest rejected/not-generated state.
- [ ] Shows the human reviewer—not the AI—rejecting the link with a note.
- [ ] Opens **Export** in the cockpit header → **Proof pack → Markdown** in the **Export Center** and shows the downloaded Markdown audit artifact.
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
- [ ] The **Export Center** lists **Proof pack → Markdown / JSON** and **Case record → Markdown / JSON**; each is a native browser download (no client-side navigation) and the proof-pack group shows **“Audit artifact — not a legal filing.”**
- [ ] **Proof pack → Markdown** downloads a Markdown artifact through the owner-only API; **Proof pack → JSON** downloads the machine-readable proof pack.
- [ ] Selecting a candidate in Graph or Candidates opens the **Candidate Inspector** and auto-opens the **Evidence Tray**; switching candidates never shows the previous candidate’s arguments, evidence, note or history.
- [ ] The **Evidence Tray** shows raw value, normalized value, source quote, page number, comparison state and comparison method for every attribute of the selected link.
- [ ] A foreign case or candidate remains inaccessible (`404`, matching the RLS resource-disclosure pattern).
- [ ] No candidate row is mutated by cross-examination; records remain append-only.

## 6. UI, accessibility & responsive verification

### Responsive layout (Playwright, real browser)

- [x] Mobile `390×844` — single-column stack before analysis, after analysis, and after candidate selection; no page-level horizontal overflow.
- [x] Tablet `768×1024` — single-column stack after candidate selection; no page-level horizontal overflow.
- [x] Laptop `1024×768` — two panes side by side (canvas + narrowed inspector); no page-level horizontal overflow.
- [x] Desktop `1280×900` — two panes side by side with the wider fixed `400px` inspector (asserted wider than laptop); no page-level horizontal overflow.
- [x] Candidate table switches to stacked cards below `sm` and keeps a mobile-visible **Sort score** control outside the hidden table header.
- [x] Evidence Tray and all workspace panes are width-contained (`min-w-0`, `max-w-full`).

### Accessibility checks (component and implementation assertions)

These checks are verified by component/DOM tests or by source-level assertions — not by a computed accessibility audit. Computed contrast ratios, full keyboard-only walkthroughs and screen-reader passes remain the unchecked manual items below.

- [x] Skip link **“Skip to main content”** is the first focusable element and targets the `#main-content` main landmark.
- [x] Global `:focus-visible` outline on native and custom focusable controls (implementation assertion: the global rule in `app/globals.css`; not a rendered-browser audit).
- [x] `prefers-reduced-motion: reduce` disables animations/transitions and smooth scrolling (implementation assertion: the global media query in `app/globals.css`; not a rendered-browser audit).
- [x] Named landmarks: **Evidence canvas**, **Candidate inspector**, **Reviewer workflow**, **Adversarial cross-examination**.
- [x] Status is never colour-only: graph edges carry a status word, workflow steps show `Done` / `Next` / `Ready`, and review/comparison/run statuses are text-bearing badges.
- [x] Persistent polite live regions for analysis status, upload status, cross-examination result, sort direction and filtered graph count; alerts use `role="alert"` outside those regions.
- [x] Keyboard reachability: native buttons/links for candidate rows, accordion triggers, Export Center items, graph disclosures with node-specific names, and the mobile sort control.
- [x] Long-content wrapping for filenames, quotes, AI summaries, review notes, actor metadata and section descriptions (component tests assert wrapping classes such as `overflow-wrap: anywhere` / `break-words`; not a rendered-layout audit).
- [x] AA contrast treatments for the active run-mode hint and extraction-error/remove-hover text (class/token-level assertions, e.g. full-opacity `text-primary-foreground` and `text-foreground` on tinted destructive surfaces; no computed contrast-ratio audit).
- [ ] Manual keyboard-only pass through the recorded demo flow (Tab / Shift+Tab / Enter / Space / Escape).
- [ ] Manual screen-reader spot-check (VoiceOver or NVDA) of select candidate → Cross-examine → Reject → Export.
- [ ] Manual visual check in light and dark themes at desktop and mobile widths.

### Visual polish & component evidence

- [x] Component tests cover the redesigned surfaces: `CaseCockpitHeader`, `GuidedWorkflowStrip`, `ExportCenter`, `WorkspaceShell`, `EvidenceCanvas`, `CandidateInspector`, `InspectorSection`, `EvidenceTray`, `CrossExaminationPanel` (valid, rejected, not-generated, pending, API-failure states), `EvidenceGraph`, `CandidateTable`, `DocumentRail`, `ProcessControls`.
- [x] `pnpm typecheck` passes; `pnpm lint` passes.
- [x] `pnpm test` passes — 49 files, 306 tests (unit + integration + React Testing Library component tests).
- [x] `pnpm build` passes — supported `next build --webpack` production build.
- [ ] Capture final desktop (two-pane) and mobile (stacked) screenshots of the demo case as visual evidence for the submission, if the form allows attachments.

### Updated E2E result

- [x] `pnpm e2e` — **3/3 Chromium specs passed** on 19 Dec 2026 from the `ui-ux-two-pane-workspace` worktree against the supported Webpack production build (`pnpm build` + `pnpm start` with `E2E_BASE_URL=http://localhost:3000`):
  - `auth.spec.ts` — guest guard, sign-up, sign-out, sign-in;
  - `demo-case.spec.ts` — load 8 synthetic documents → run analysis → accept / reject / defer with notes → audit timeline → persistence after reload;
  - `courtroom-proof-pack.spec.ts` — sign-up → load → run → open `D1 ↔ D7` → cross-examine → reject → **Export → Proof pack → Markdown** download → proof-pack content (including the observed cross-examination status and reason) → responsive layout checks at 390, 768, 1024 and 1280 px.

---

## 7. Final verification before submitting

- [x] `supabase/migrations/0002_single_running_run.sql` applied.
- [x] `supabase/migrations/0003_harden_rls_auto_enable.sql` applied; advisor rerun shows only the Free-plan `auth_leaked_password_protection` accepted-risk warning.
- [ ] `supabase/migrations/0004_cross_examinations.sql` applied to the demo Supabase project.
- [x] `pnpm typecheck` passes.
- [x] `pnpm test` passes — 49 files, 306 tests.
- [x] `pnpm build` passes — uses Next.js 16’s supported `next build --webpack` production build.
- [x] Build wording in `README.md` documents that the local default Turbopack build is blocked by the sandbox’s local port-binding restriction.
- [ ] Vercel deployment is live with server-only `FIREWORKS_API_KEY` and `SUPABASE_SECRET_KEY`; production smoke passes signup → load demo → run → cross-examine → reject → export.
- [ ] `plans/evidence/eval-report.json` and `plans/evidence/bench-report.json` are present.
- [x] `pnpm e2e` is green against a real Supabase + Fireworks environment — 3/3 Chromium specs passed on 19 Dec 2026 (see §6).
- [ ] Demo rehearsal is timed, targets 1:50, and remains under the 2:00 hard ceiling, including the extraction fallback and proof-pack download.
- [ ] Nexus screenshot and usage note are ready for the private submission field.
- [ ] Re-read the current hackathon rules page and submit before the deadline.
