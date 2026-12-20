// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { CaseCockpit } from "@/components/workspace/case-cockpit"
import type { ProcessRunState } from "@/hooks/use-process-run"
import type {
  CandidateWithEvidence,
  CaseRow,
  DocumentRow,
  ProcessingRunRow,
  ReviewStatus,
} from "@/lib/types"

const { startRunMock, runState } = vi.hoisted(() => {
  const startRun = vi.fn().mockResolvedValue(undefined)
  return {
    startRunMock: startRun,
    runState: {
      isRunning: false,
      mode: "concurrent",
      documentStatuses: {},
      summary: null,
      errorMessage: null,
      setMode: vi.fn(),
      startRun,
    } satisfies ProcessRunState,
  }
})

vi.mock("@/hooks/use-process-run", () => ({
  useProcessRun: () => runState,
}))

vi.mock("@/components/cases/delete-case-dialog", () => ({
  DeleteCaseDialog: () => <button type="button">Delete case</button>,
}))

vi.mock("@/components/workspace/export-center", () => ({
  ExportCenter: () => <button type="button">Export</button>,
}))

vi.mock("@/components/workspace/case-workspace", () => ({
  CaseWorkspace: (props: {
    readonly selectedCandidateId: string | null
    readonly candidates: readonly CandidateWithEvidence[]
    readonly onSelectCandidate: (candidateId: string) => void
    readonly onCrossExaminationResult: (
      candidateId: string,
      status: "valid" | "rejected" | "not_generated"
    ) => void
    readonly onDecisionRecorded: (
      candidateId: string,
      status: ReviewStatus
    ) => void
  }) => (
    <div data-testid="workspace-canvas">
      <p data-testid="selected-candidate">
        {props.selectedCandidateId ?? "none"}
      </p>
      {props.candidates.map((candidate) => (
        <div key={candidate.id}>
          <button
            type="button"
            onClick={() => props.onSelectCandidate(candidate.id)}
          >
            Select {candidate.id}
          </button>
          <button
            type="button"
            onClick={() =>
              props.onCrossExaminationResult(candidate.id, "valid")
            }
          >
            Cross-examine {candidate.id}
          </button>
          <button
            type="button"
            onClick={() =>
              props.onDecisionRecorded(candidate.id, "rejected_by_reviewer")
            }
          >
            Record decision {candidate.id}
          </button>
        </div>
      ))}
    </div>
  ),
}))

const caseRow: CaseRow = {
  id: "case-1",
  owner_id: "user-1",
  title: "Synthetic Demo Case",
  description: "A live review cockpit",
  status: "review",
  is_synthetic: true,
  client_id: null,
  template_key: null,
  playbook_key: null,
  playbook_version: null,
  created_at: "2026-12-18T00:00:00.000Z",
  updated_at: "2026-12-18T00:10:00.000Z",
}

const document: DocumentRow = {
  id: "document-1",
  case_id: "case-1",
  filename: "D1-passport.pdf",
  mime_type: "application/pdf",
  storage_path: "case-1/D1-passport.pdf",
  file_sha256: "a".repeat(64),
  page_count: 1,
  status: "completed",
  error_code: null,
  error_message: null,
  extraction_run_id: "run-1",
  checklist_item_id: null,
  upload_source: "consultant",
  created_at: "2026-12-18T00:00:00.000Z",
  updated_at: "2026-12-18T00:01:00.000Z",
}

const completedRun: ProcessingRunRow = {
  id: "run-1",
  case_id: "case-1",
  model_id: "accounts/fireworks/models/glm-5p3-flash",
  prompt_version: "prompt-v1",
  schema_version: "schema-v1",
  normalization_version: "normalization-v1",
  ranking_version: "ranking-v1",
  concurrency_limit: 4,
  mode: "concurrent",
  status: "completed",
  started_at: "2026-12-18T00:04:00.000Z",
  completed_at: "2026-12-18T00:05:00.000Z",
  duration_ms: 60_000,
  metadata: {},
  created_at: "2026-12-18T00:04:00.000Z",
}

function candidate(id: string): CandidateWithEvidence {
  return {
    id,
    caseId: "case-1",
    rankingScore: 42,
    rankingBreakdown: {},
    reviewLabel: null,
    reviewStatus: "needs_review",
    conflictCount: 0,
    explanation: null,
    explanationFactIds: [],
    explanationStatus: "not_generated",
    mentionA: {
      id: `mention-a-${id}`,
      mentionKey: "a",
      displayName: "Demo Person",
      roleInDocument: "applicant",
      documentId: "document-1",
      documentFilename: "D1-passport.pdf",
      facts: [],
    },
    mentionB: {
      id: `mention-b-${id}`,
      mentionKey: "b",
      displayName: "Demo Person",
      roleInDocument: "applicant",
      documentId: "document-2",
      documentFilename: "D7-application.pdf",
      facts: [],
    },
    evidence: [],
    reviewEvents: [],
  }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("CaseCockpit", () => {
  it("places the primary Run analysis action in the cockpit header above the canvas", () => {
    render(
      <CaseCockpit
        caseRow={caseRow}
        documents={[document]}
        mentions={[]}
        candidates={[candidate("c1")]}
        runs={[completedRun]}
        auditEvents={[]}
      />
    )

    const runButton = screen.getByRole("button", { name: "Run analysis" })
    const header = screen.getByRole("region", { name: caseRow.title })
    const workspace = screen.getByTestId("workspace-canvas")

    expect(header).toContainElement(runButton)
    expect(
      runButton.compareDocumentPosition(workspace) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    const packetLink = screen.getByRole("link", {
      name: "Download review packet ZIP",
    })
    expect(header).toContainElement(packetLink)
    expect(packetLink).toHaveAttribute(
      "href",
      "/api/cases/case-1/review-packet"
    )
    expect(packetLink).toHaveAttribute("download")

    fireEvent.click(runButton)
    expect(startRunMock).toHaveBeenCalledWith({ forceReprocess: false })
  })

  it("advances the guided workflow live and keeps state per candidate", () => {
    render(
      <CaseCockpit
        caseRow={caseRow}
        documents={[document]}
        mentions={[]}
        candidates={[candidate("c1"), candidate("c2")]}
        runs={[completedRun]}
        auditEvents={[]}
      />
    )

    expect(screen.getByText("Next: Select a candidate")).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Select c1" }))
    expect(screen.getByTestId("selected-candidate")).toHaveTextContent("c1")
    expect(screen.getByText("Next: Cross-examine")).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine c1" }))
    expect(screen.getByText("Next: Record decision")).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Record decision c1" }))
    expect(screen.getByText("Next: Export proof pack")).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Select c2" }))
    expect(screen.getByText("Next: Cross-examine")).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Cross-examine c2" }))
    expect(screen.getByText("Next: Record decision")).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Select c1" }))
    expect(screen.getByText("Next: Export proof pack")).toBeVisible()
  })

  it("restores persisted cross-examination presence per candidate", () => {
    render(
      <CaseCockpit
        caseRow={caseRow}
        documents={[document]}
        mentions={[]}
        candidates={[candidate("c1"), candidate("c2")]}
        runs={[completedRun]}
        auditEvents={[]}
        initialCrossExaminationCandidateIds={["c1"]}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Select c1" }))
    expect(screen.getByText("Next: Record decision")).toBeVisible()

    fireEvent.click(screen.getByRole("button", { name: "Select c2" }))
    expect(screen.getByText("Next: Cross-examine")).toBeVisible()
  })
})
