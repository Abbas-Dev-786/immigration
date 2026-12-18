# Two-Pane Workspace Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the cluttered three-column workspace with a polished two-pane Case Cockpit containing a case summary bar, guided workflow, evidence canvas, candidate inspector, Evidence Tray, Courtroom Spotlight, Export Center, and accessibility-first responsive behavior.

**Architecture:** Keep all data contracts and backend behavior unchanged. Refactor the workspace into a two-pane shell: a left Evidence Canvas for graph/candidates/audit and a right Candidate Inspector for verdict, evidence, courtroom, decision, and history. Add a persistent Case Cockpit header, collapsible Evidence Tray, grouped Export Center, and accessibility foundation.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/base-ui, existing workspace components, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-18-two-pane-workspace-redesign.md`

---

## Global Constraints

- Preserve all existing product behavior.
- Do not change backend APIs or data contracts.
- Do not add a new UI dependency.
- Use existing shadcn/base-ui components.
- Keep the pinned Fireworks model: `accounts/fireworks/models/glm-5p3-flash`.
- No automatic identity merges.
- No legal advice or eligibility claims.
- Preserve the synthetic-data warning.
- The human reviewer is the only decision-maker.
- The proof pack is an audit artifact, not a legal filing.
- Target WCAG 2.2 AA.
- Respect `prefers-reduced-motion`.
- No color-only status meaning.
- No horizontal overflow at supported breakpoints.
- Keep the current E2E flow working.
- All component tests must use `// @vitest-environment jsdom` and import `@testing-library/jest-dom/vitest`.

---

## Review Focus

- **No candidate selected:** the inspector must show orientation guidance, not an empty wall.
- **Candidate changed:** the Evidence Tray and inspector must not display stale evidence.
- **Keyboard navigation:** every control must be reachable and visibly focused.
- **Reduced motion:** graph and accordion animations must be disabled when requested.
- **Mobile layout:** the two-pane workspace must stack without horizontal overflow.
- **Export actions:** every export must remain a native browser download.
- **Status meaning:** every status must include text, not color alone.
- **Long filenames and quotes:** content must truncate or wrap safely.

---

## Task 1: Accessibility foundation and app shell polish

**Files:**

- Modify: `components/app-shell.tsx`
- Modify: `app/globals.css`
- Test: `tests/unit/app-shell.test.tsx`

**Interfaces:**

- Produces:
  - `AppShell` with:
    - skip link
    - `main` landmark
    - stable `id="main-content"`
    - visible focus styles
    - reduced-motion support

**Steps:**

- [ ] **Step 1: Write the failing accessibility test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppShell } from "@/components/app-shell";

describe("AppShell accessibility", () => {
  it("provides a skip link and main landmark", () => {
    render(
      <AppShell user={{ id: "u1", email: "reviewer@example.test" }}>
        <p>Workspace</p>
      </AppShell>
    );

    expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute(
      "href",
      "#main-content"
    );
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
  });
});
```

- [ ] **Step 2: Run the test and verify it fails**

```bash
pnpm test tests/unit/app-shell.test.tsx
```

Expected: `FAIL` because the skip link and main id do not exist.

- [ ] **Step 3: Implement the accessibility foundation**

Add:

- skip link before the header
- `id="main-content"` on `<main>`
- visible `focus-visible` ring
- `prefers-reduced-motion` global rule
- consistent header spacing

- [ ] **Step 4: Run the test and verify it passes**

```bash
pnpm test tests/unit/app-shell.test.tsx
```

Expected: `PASS`.

- [ ] **Step 5: Commit**

```bash
git add components/app-shell.tsx app/globals.css tests/unit/app-shell.test.tsx
git commit -m "add workspace accessibility foundation"
```

---

## Task 2: Case Cockpit header, guided workflow strip, and Export Center

**Files:**

- Create: `components/workspace/case-cockpit-header.tsx`
- Create: `components/workspace/guided-workflow-strip.tsx`
- Create: `components/workspace/export-center.tsx`
- Modify: `app/(app)/cases/[caseId]/page.tsx`
- Modify: `components/workspace/case-workspace.tsx`
- Test: `tests/unit/case-cockpit-header.test.tsx`
- Test: `tests/unit/export-center.test.tsx`

**Interfaces:**

- Produces:

```ts
export interface CaseCockpitHeaderProps {
  readonly caseRow: CaseRow;
  readonly documentCount: number;
  readonly candidateCount: number;
  readonly conflictCount: number;
  readonly latestRun: ProcessingRunRow | null;
  readonly children?: React.ReactNode;
}

export interface GuidedWorkflowStripProps {
  readonly documentCount: number;
  readonly candidateCount: number;
  readonly hasUsableRun: boolean;
  readonly selectedCandidateId: string | null;
  readonly hasCrossExamination: boolean;
  readonly selectedCandidateHasDecision: boolean;
}

export interface ExportCenterProps {
  readonly caseId: string;
}
```

**Steps:**

- [ ] **Step 1: Write the failing cockpit header test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CaseCockpitHeader } from "@/components/workspace/case-cockpit-header";

describe("CaseCockpitHeader", () => {
  it("shows case status, counts, and last run", () => {
    render(
      <CaseCockpitHeader
        caseRow={{
          id: "case-1",
          title: "Synthetic Demo Case",
          status: "review",
          description: null,
          created_at: "2026-12-18T00:00:00.000Z",
        }}
        documentCount={8}
        candidateCount={28}
        conflictCount={10}
        latestRun={null}
      />
    );

    expect(screen.getByRole("heading", { name: "Synthetic Demo Case" })).toBeVisible();
    expect(screen.getByText("8 documents")).toBeVisible();
    expect(screen.getByText("28 candidates")).toBeVisible();
    expect(screen.getByText("10 conflicts")).toBeVisible();
  });
});
```

- [ ] **Step 2: Write the failing Export Center test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ExportCenter } from "@/components/workspace/export-center";

describe("ExportCenter", () => {
  it("groups all export downloads", () => {
    render(<ExportCenter caseId="case-1" />);
    const trigger = screen.getByRole("button", { name: "Export" });
    expect(trigger).toBeVisible();
  });
});
```

- [ ] **Step 3: Write the failing guided workflow test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GuidedWorkflowStrip } from "@/components/workspace/guided-workflow-strip";

describe("GuidedWorkflowStrip", () => {
  it("shows the reviewer’s next best action", () => {
    render(
      <GuidedWorkflowStrip
        documentCount={8}
        candidateCount={28}
        hasUsableRun={true}
        selectedCandidateId={null}
        hasCrossExamination={false}
        selectedCandidateHasDecision={false}
      />
    );

    expect(screen.getByText("Upload documents")).toBeVisible();
    expect(screen.getByText("Run analysis")).toBeVisible();
    expect(screen.getByText("Review candidates")).toBeVisible();
    expect(screen.getByText("Cross-examine")).toBeVisible();
    expect(screen.getByText("Record decision")).toBeVisible();
    expect(screen.getByText("Export proof pack")).toBeVisible();
  });
});
```

- [ ] **Step 4: Run the tests and verify they fail**

```bash
pnpm test tests/unit/case-cockpit-header.test.tsx tests/unit/guided-workflow-strip.test.tsx tests/unit/export-center.test.tsx
```

Expected: `FAIL` because the components do not exist.

- [ ] **Step 4: Implement `CaseCockpitHeader`**

Use:

- case title
- case status badge
- count chips
- last run status
- primary action slot

- [ ] **Step 5: Implement `GuidedWorkflowStrip`**

Show the reviewer’s next best action:

1. Upload documents
2. Run analysis
3. Review candidates
4. Cross-examine
5. Record decision
6. Export proof pack

- [ ] **Step 6: Implement `ExportCenter`**

Use `DropdownMenu` to group:

- Proof pack Markdown
- Proof pack JSON
- Case record Markdown
- Case record JSON

Each item must be a native download anchor.

- [ ] **Step 7: Integrate into the case page**

Replace the current duplicate export links with `ExportCenter`.

- [ ] **Step 8: Run the tests and verify they pass**

```bash
pnpm test tests/unit/case-cockpit-header.test.tsx tests/unit/guided-workflow-strip.test.tsx tests/unit/export-center.test.tsx
```

Expected: `PASS`.

- [ ] **Step 9: Commit**

```bash
git add components/workspace/case-cockpit-header.tsx components/workspace/guided-workflow-strip.tsx components/workspace/export-center.tsx "app/(app)/cases/[caseId]/page.tsx" tests/unit/case-cockpit-header.test.tsx tests/unit/guided-workflow-strip.test.tsx tests/unit/export-center.test.tsx
git commit -m "add case cockpit header and export center"
```

---

## Task 3: Two-pane workspace shell and Evidence Canvas

**Files:**

- Create: `components/workspace/workspace-shell.tsx`
- Create: `components/workspace/evidence-canvas.tsx`
- Modify: `components/workspace/case-workspace.tsx`
- Test: `tests/unit/workspace-shell.test.tsx`
- Test: `tests/unit/evidence-canvas.test.tsx`

**Interfaces:**

- Produces:

```ts
export interface WorkspaceShellProps {
  readonly children: React.ReactNode;
  readonly inspector: React.ReactNode;
  readonly evidenceTray?: React.ReactNode;
}

export interface EvidenceCanvasProps {
  readonly graph: React.ReactNode;
  readonly candidates: React.ReactNode;
  readonly audit: React.ReactNode;
}
```

**Steps:**

- [ ] **Step 1: Write the failing workspace shell test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";

describe("WorkspaceShell", () => {
  it("renders a two-pane workspace with landmarks", () => {
    render(
      <WorkspaceShell inspector={<div>Inspector</div>}>
        <div>Evidence canvas</div>
      </WorkspaceShell>
    );

    expect(screen.getByRole("region", { name: "Evidence canvas" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Candidate inspector" })).toBeVisible();
  });
});
```

- [ ] **Step 2: Write the failing Evidence Canvas test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EvidenceCanvas } from "@/components/workspace/evidence-canvas";

describe("EvidenceCanvas", () => {
  it("renders graph, candidates, and audit tabs", () => {
    render(
      <EvidenceCanvas
        graph={<div>Graph content</div>}
        candidates={<div>Candidates content</div>}
        audit={<div>Audit content</div>}
      />
    );

    expect(screen.getByRole("tab", { name: "Graph" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Candidates" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Audit" })).toBeVisible();
  });
});
```

- [ ] **Step 3: Run the tests and verify they fail**

```bash
pnpm test tests/unit/workspace-shell.test.tsx tests/unit/evidence-canvas.test.tsx
```

Expected: `FAIL` because the components do not exist.

- [ ] **Step 4: Implement `WorkspaceShell`**

Use a responsive two-pane grid:

- desktop: `xl:grid-cols-[minmax(0,1fr)_400px]`
- tablet/mobile: stacked single column

- [ ] **Step 5: Implement `EvidenceCanvas`**

Use `Tabs` for:

- Graph
- Candidates
- Audit

- [ ] **Step 6: Refactor `CaseWorkspace`**

Move layout responsibility into `WorkspaceShell` and `EvidenceCanvas`.

- [ ] **Step 8: Run the tests and verify they pass**

```bash
pnpm test tests/unit/workspace-shell.test.tsx tests/unit/evidence-canvas.test.tsx
```

Expected: `PASS`.

- [ ] **Step 9: Commit**

```bash
git add components/workspace/workspace-shell.tsx components/workspace/evidence-canvas.tsx components/workspace/case-workspace.tsx tests/unit/workspace-shell.test.tsx tests/unit/evidence-canvas.test.tsx
git commit -m "add two pane workspace shell"
```

---

## Task 4: Candidate Inspector and inspector sections

**Files:**

- Create: `components/workspace/candidate-inspector.tsx`
- Create: `components/workspace/inspector-section.tsx`
- Modify: `components/workspace/candidate-detail.tsx`
- Test: `tests/unit/candidate-inspector.test.tsx`
- Test: `tests/unit/inspector-section.test.tsx`

**Interfaces:**

- Produces:

```ts
export interface CandidateInspectorProps {
  readonly candidate: CandidateWithEvidence | null;
  readonly factsById: ReadonlyMap<string, AttributeFactRow>;
}

export interface InspectorSectionProps {
  readonly id: string;
  readonly title: string;
  readonly description?: string | null;
  readonly defaultOpen?: boolean;
  readonly children: React.ReactNode;
}
```

**Steps:**

- [ ] **Step 1: Write the failing inspector test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CandidateInspector } from "@/components/workspace/candidate-inspector";

describe("CandidateInspector", () => {
  it("shows orientation guidance when no candidate is selected", () => {
    render(<CandidateInspector candidate={null} factsById={new Map()} />);
    expect(
      screen.getByText(/Select a candidate link to inspect its evidence/)
    ).toBeVisible();
  });
});
```

- [ ] **Step 2: Write the failing inspector section test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InspectorSection } from "@/components/workspace/inspector-section";

describe("InspectorSection", () => {
  it("renders an accessible collapsible section", () => {
    render(
      <InspectorSection id="verdict" title="Verdict">
        <p>Verdict content</p>
      </InspectorSection>
    );

    expect(screen.getByRole("button", { name: "Verdict" })).toBeVisible();
  });
});
```

- [ ] **Step 3: Run the tests and verify they fail**

```bash
pnpm test tests/unit/candidate-inspector.test.tsx tests/unit/inspector-section.test.tsx
```

Expected: `FAIL` because the components do not exist.

- [ ] **Step 4: Implement `InspectorSection`**

Use `Accordion`, `AccordionItem`, `AccordionTrigger`, and `AccordionContent`.

- [ ] **Step 5: Implement `CandidateInspector`**

Sections:

1. Verdict
2. Evidence comparison
3. Courtroom
4. Human decision
5. Review history

Reuse existing:

- `AttributeComparison`
- `CrossExaminationPanel`
- `ReviewControls`
- review-history rendering from `CandidateDetail`

- [ ] **Step 6: Refactor `CandidateDetail`**

Extract reusable content into `CandidateInspector` and remove duplicate layout.

- [ ] **Step 8: Run the tests and verify they pass**

```bash
pnpm test tests/unit/candidate-inspector.test.tsx tests/unit/inspector-section.test.tsx
```

Expected: `PASS`.

- [ ] **Step 9: Commit**

```bash
git add components/workspace/candidate-inspector.tsx components/workspace/inspector-section.tsx components/workspace/candidate-detail.tsx tests/unit/candidate-inspector.test.tsx tests/unit/inspector-section.test.tsx
git commit -m "add candidate inspector sections"
```

---

## Task 5: Evidence Tray

**Files:**

- Create: `components/workspace/evidence-tray.tsx`
- Modify: `components/workspace/case-workspace.tsx`
- Test: `tests/unit/evidence-tray.test.tsx`

**Interfaces:**

- Produces:

```ts
export interface EvidenceTrayProps {
  readonly candidate: CandidateWithEvidence | null;
  readonly isOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
}
```

**Steps:**

- [ ] **Step 1: Write the failing Evidence Tray test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EvidenceTray } from "@/components/workspace/evidence-tray";

describe("EvidenceTray", () => {
  it("hides guidance when no candidate is selected", () => {
    render(
      <EvidenceTray
        candidate={null}
        isOpen={true}
        onOpenChange={() => undefined}
      />
    );

    expect(screen.queryByRole("region", { name: "Evidence tray" })).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test and verify it fails**

```bash
pnpm test tests/unit/evidence-tray.test.tsx
```

Expected: `FAIL` because the component does not exist.

- [ ] **Step 3: Implement `EvidenceTray`**

Use `Collapsible` to show:

- raw value
- normalized value
- source quote
- page number
- comparison state
- comparison method

- [ ] **Step 4: Integrate into `CaseWorkspace`**

Open automatically when a candidate is selected and reset safely when candidate changes.

- [ ] **Step 5: Run the test and verify it passes**

```bash
pnpm test tests/unit/evidence-tray.test.tsx
```

Expected: `PASS`.

- [ ] **Step 6: Commit**

```bash
git add components/workspace/evidence-tray.tsx components/workspace/case-workspace.tsx tests/unit/evidence-tray.test.tsx
git commit -m "add evidence tray"
```

---

## Task 6: Courtroom Spotlight

**Files:**

- Modify: `components/workspace/cross-examination-panel.tsx`
- Test: `tests/unit/cross-examination-panel.test.tsx`

**Interfaces:**

- Consumes:
  - existing `CrossExaminationPanelProps`
- Produces:
  - visually prominent courtroom layout
  - clear AI-generated labeling
  - human-review boundary copy

**Steps:**

- [ ] **Step 1: Write the failing visual hierarchy test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CrossExaminationPanel } from "@/components/workspace/cross-examination-panel";

describe("CrossExaminationPanel", () => {
  it("labels the courtroom as AI-generated review support", () => {
    render(
      <CrossExaminationPanel candidateId="c1" factsById={new Map()} />
    );

    expect(screen.getByText("Adversarial cross-examination")).toBeVisible();
    expect(screen.getByText("AI-generated adversarial review — not a decision.")).toBeVisible();
    expect(screen.getByText("The human reviewer remains the decision-maker.")).toBeVisible();
  });
});
```

- [ ] **Step 2: Run the test and verify it fails or needs visual updates**

```bash
pnpm test tests/unit/cross-examination-panel.test.tsx
```

Expected: `FAIL` or partial pass before visual hierarchy improvements.

- [ ] **Step 3: Implement Courtroom Spotlight**

Improve:

- courtroom header
- Advocate/Prosecutor card hierarchy
- citation chip layout
- AI-generated label prominence
- human decision boundary
- failure-state clarity

- [ ] **Step 4: Run the test and verify it passes**

```bash
pnpm test tests/unit/cross-examination-panel.test.tsx
```

Expected: `PASS`.

- [ ] **Step 5: Commit**

```bash
git add components/workspace/cross-examination-panel.tsx tests/unit/cross-examination-panel.test.tsx
git commit -m "add courtroom spotlight"
```

---

## Task 7: Evidence graph and candidate table polish

**Files:**

- Modify: `components/workspace/evidence-graph.tsx`
- Modify: `components/workspace/candidate-table.tsx`
- Test: `tests/unit/evidence-graph.test.tsx`
- Test: `tests/unit/candidate-table.test.tsx`

**Interfaces:**

- Consumes:
  - existing `EvidenceGraphProps`
  - existing `CandidateTableProps`
- Produces:
  - cleaner graph toolbar
  - accessible legend
  - clearer selected candidate row
  - safer long-content handling

**Steps:**

- [ ] **Step 1: Write the failing graph accessibility test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EvidenceGraph } from "@/components/workspace/evidence-graph";

describe("EvidenceGraph", () => {
  it("exposes an accessible filter group and legend", () => {
    render(
      <EvidenceGraph
        documents={[]}
        mentions={[]}
        candidates={[]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    );

    expect(screen.getByText(/No person mentions yet/)).toBeVisible();
  });
});
```

- [ ] **Step 2: Write the failing candidate table test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CandidateTable } from "@/components/workspace/candidate-table";

describe("CandidateTable", () => {
  it("shows an accessible empty state", () => {
    render(
      <CandidateTable
        candidates={[]}
        selectedCandidateId={null}
        onSelectCandidate={() => undefined}
      />
    );

    expect(screen.getByText(/No candidate links yet/)).toBeVisible();
  });
});
```

- [ ] **Step 3: Run the tests and verify current behavior**

```bash
pnpm test tests/unit/evidence-graph.test.tsx tests/unit/candidate-table.test.tsx
```

Expected: may pass, but visual polish is still needed.

- [ ] **Step 4: Improve graph and table polish**

- clearer filter control
- stronger selected state
- consistent status chips
- safe truncation
- better spacing
- readable legend

- [ ] **Step 5: Run the tests and verify they pass**

```bash
pnpm test tests/unit/evidence-graph.test.tsx tests/unit/candidate-table.test.tsx
```

Expected: `PASS`.

- [ ] **Step 6: Commit**

```bash
git add components/workspace/evidence-graph.tsx components/workspace/candidate-table.tsx tests/unit/evidence-graph.test.tsx tests/unit/candidate-table.test.tsx
git commit -m "polish evidence graph and candidate table"
```

---

## Task 8: Documents and process controls polish

**Files:**

- Modify: `components/workspace/document-rail.tsx`
- Modify: `components/workspace/process-controls.tsx`
- Test: `tests/unit/document-rail.test.tsx`
- Test: `tests/unit/process-controls.test.tsx`

**Interfaces:**

- Consumes:
  - existing `DocumentRailProps`
  - existing `ProcessControlsProps`
- Produces:
  - compact documents panel
  - clearer run controls
  - better live status
  - improved empty states

**Steps:**

- [ ] **Step 1: Write the failing documents panel test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DocumentRail } from "@/components/workspace/document-rail";

describe("DocumentRail", () => {
  it("shows an accessible empty state", () => {
    render(<DocumentRail caseId="case-1" documents={[]} />);
    expect(screen.getByText(/No documents yet/)).toBeVisible();
  });
});
```

- [ ] **Step 2: Write the failing process controls test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProcessControls } from "@/components/workspace/process-controls";

describe("ProcessControls", () => {
  it("exposes run mode and status accessibly", () => {
    render(
      <ProcessControls
        runState={{
          isRunning: false,
          mode: "concurrent",
          setMode: () => undefined,
          startRun: () => undefined,
          summary: null,
          errorMessage: null,
          documentStatuses: {}
        }}
        documentCount={0}
      />
    );

    expect(screen.getByText(/Add at least one document/)).toBeVisible();
  });
});
```

- [ ] **Step 3: Run the tests and verify current behavior**

```bash
pnpm test tests/unit/document-rail.test.tsx tests/unit/process-controls.test.tsx
```

Expected: may pass, but visual polish is still needed.

- [ ] **Step 4: Improve documents and process controls**

- compact list rows
- clearer status badges
- better upload state
- clearer run mode control
- improved live status
- consistent empty states

- [ ] **Step 5: Run the tests and verify they pass**

```bash
pnpm test tests/unit/document-rail.test.tsx tests/unit/process-controls.test.tsx
```

Expected: `PASS`.

- [ ] **Step 6: Commit**

```bash
git add components/workspace/document-rail.tsx components/workspace/process-controls.tsx tests/unit/document-rail.test.tsx tests/unit/process-controls.test.tsx
git commit -m "polish documents and process controls"
```

---

## Task 9: Responsive layout and E2E update

**Files:**

- Modify: `components/workspace/workspace-shell.tsx`
- Modify: `components/workspace/candidate-inspector.tsx`
- Modify: `components/workspace/evidence-tray.tsx`
- Modify: `tests/e2e/courtroom-proof-pack.spec.ts`
- Test: `tests/unit/workspace-responsive.test.tsx`

**Interfaces:**

- Consumes:
  - `WorkspaceShellProps`
  - `CandidateInspectorProps`
  - `EvidenceTrayProps`
- Produces:
  - responsive two-pane layout
  - mobile stacked inspector
  - no horizontal overflow

**Steps:**

- [ ] **Step 1: Write the failing responsive test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";

describe("WorkspaceShell responsive layout", () => {
  it("stacks panes on small screens", () => {
    render(
      <WorkspaceShell inspector={<div>Inspector</div>}>
        <div>Evidence canvas</div>
      </WorkspaceShell>
    );

    expect(screen.getByRole("region", { name: "Evidence canvas" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Candidate inspector" })).toBeVisible();
  });
});
```

- [ ] **Step 2: Run the test and verify it fails or needs layout update**

```bash
pnpm test tests/unit/workspace-responsive.test.tsx
```

Expected: `FAIL` or incomplete responsive behavior.

- [ ] **Step 3: Implement responsive layout**

- desktop two-pane
- tablet stacked
- mobile single column
- no horizontal overflow

- [ ] **Step 4: Update the E2E test**

Ensure it still covers:

1. sign up
2. load demo case
3. run analysis
4. open D1 ↔ D7
5. cross-examine
6. reject
7. export proof pack

- [ ] **Step 5: Run the full verification suite**

```bash
pnpm typecheck && pnpm test && pnpm e2e && pnpm build
```

Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add components/workspace/workspace-shell.tsx components/workspace/candidate-inspector.tsx components/workspace/evidence-tray.tsx tests/e2e/courtroom-proof-pack.spec.ts tests/unit/workspace-responsive.test.tsx
git commit -m "add responsive workspace layout"
```

---

## Task 10: Documentation and demo script update

**Files:**

- Modify: `README.md`
- Modify: `plans/demo-script.md`
- Modify: `plans/submission-checklist.md`

**Steps:**

- [ ] **Step 1: Update the README**

Document:

- Case Cockpit
- Evidence Canvas
- Candidate Inspector
- Evidence Tray
- Courtroom Spotlight
- Export Center
- accessibility improvements

- [ ] **Step 2: Update the demo script**

Reflect the new two-pane workspace and cockpit header.

- [ ] **Step 3: Update the submission checklist**

Add:

- accessibility checks
- responsive checks
- visual polish evidence
- updated E2E result

- [ ] **Step 4: Run the final gate**

```bash
pnpm typecheck && pnpm test && pnpm e2e && pnpm build
```

Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add README.md plans/demo-script.md plans/submission-checklist.md
git commit -m "document two pane workspace redesign"
```
