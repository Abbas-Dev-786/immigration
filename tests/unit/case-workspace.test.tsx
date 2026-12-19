// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { CaseWorkspace } from "@/components/workspace/case-workspace"
import type {
  AttributeFactRow,
  CandidateWithEvidence,
  CrossExaminationStatus,
  ReviewStatus,
} from "@/lib/types"

vi.mock("@/components/ui/tabs", () => ({
  Tabs: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="evidence-canvas">{children}</div>
  ),
  TabsContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  TabsList: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  TabsTrigger: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}))

vi.mock("@/components/workspace/audit-timeline", () => ({
  AuditTimeline: () => <div data-testid="audit-timeline" />,
}))
const { candidateInspectorProps } = vi.hoisted(() => ({
  candidateInspectorProps: [] as Array<{
    readonly candidate: unknown
    readonly factsById: ReadonlyMap<string, unknown>
    readonly onCrossExaminationResult?: (
      candidateId: string,
      status: CrossExaminationStatus
    ) => void
    readonly onDecisionRecorded?: (
      candidateId: string,
      status: ReviewStatus
    ) => void
  }>,
}))

vi.mock("@/components/workspace/candidate-inspector", () => ({
  CandidateInspector: (props: {
    readonly candidate: unknown
    readonly factsById: ReadonlyMap<string, unknown>
    readonly onCrossExaminationResult?: (
      candidateId: string,
      status: CrossExaminationStatus
    ) => void
    readonly onDecisionRecorded?: (
      candidateId: string,
      status: ReviewStatus
    ) => void
  }) => {
    candidateInspectorProps.push(props)
    return <div data-testid="candidate-inspector" />
  },
}))
vi.mock("@/components/workspace/candidate-table", () => ({
  CandidateTable: ({
    candidates,
    onSelectCandidate,
  }: {
    readonly candidates: ReadonlyArray<{ readonly id: string }>
    readonly onSelectCandidate: (candidateId: string) => void
  }) => (
    <div data-testid="candidate-table">
      {candidates.map((candidate) => (
        <button
          key={candidate.id}
          type="button"
          onClick={() => onSelectCandidate(candidate.id)}
        >
          {candidate.id}
        </button>
      ))}
    </div>
  ),
}))
vi.mock("@/components/workspace/case-workspace-panel", () => ({
  CaseWorkspacePanel: () => <div data-testid="case-workspace-panel" />,
}))
vi.mock("@/components/workspace/evidence-graph", () => ({
  EvidenceGraph: () => <div data-testid="evidence-graph" />,
}))
vi.mock("@/components/workspace/run-history", () => ({
  RunHistory: () => <div data-testid="run-history" />,
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  candidateInspectorProps.length = 0
})

describe("CaseWorkspace integration", () => {
  it("does not duplicate the cockpit Export Center proof-pack download", () => {
    render(
      <CaseWorkspace
        caseId="case-1"
        documents={[]}
        mentions={[]}
        candidates={[]}
        runs={[]}
        auditEvents={[]}
      />
    )

    expect(screen.queryByRole("link", { name: "Export proof pack" })).toBeNull()
  })

  it("passes the selected candidate and deterministic facts to CandidateInspector", () => {
    const factA: AttributeFactRow = {
      id: "fact-a",
      person_mention_id: "mention-a",
      attribute_type: "name",
      raw_value: "Demo Person",
      normalized_value: "Demo Person",
      normalization_method: "identity",
      calendar_system: null,
      identifier_type: null,
      relationship_role: null,
      relationship_person: null,
      source_page: 1,
      source_quote: "Full name: Demo Person",
      source_locator_status: "verified",
      ambiguity_status: "none",
      extraction_model_id: "test-extraction-model",
      created_at: "2026-12-18T09:00:00.000Z",
    }
    const candidate: CandidateWithEvidence = {
      id: "candidate-1",
      caseId: "case-1",
      rankingScore: 12,
      rankingBreakdown: {},
      reviewLabel: null,
      reviewStatus: "needs_review",
      conflictCount: 0,
      explanation: null,
      explanationFactIds: [],
      explanationStatus: "not_generated",
      mentionA: {
        id: "mention-a",
        mentionKey: "a",
        displayName: "Demo Person",
        roleInDocument: "applicant",
        documentId: "document-a",
        documentFilename: "birth-record.pdf",
        facts: [factA],
      },
      mentionB: {
        id: "mention-b",
        mentionKey: "b",
        displayName: "Demo Person",
        roleInDocument: "applicant",
        documentId: "document-b",
        documentFilename: "passport.pdf",
        facts: [],
      },
      evidence: [],
      reviewEvents: [],
    }

    render(
      <CaseWorkspace
        caseId="case-1"
        documents={[]}
        mentions={[]}
        candidates={[candidate]}
        runs={[]}
        auditEvents={[]}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "candidate-1" }))

    const selectedProps = candidateInspectorProps.at(-1)
    expect(screen.getByTestId("candidate-inspector")).toBeVisible()
    expect(selectedProps?.candidate).toEqual(candidate)
    expect(selectedProps?.factsById.get("fact-a")).toEqual(factA)
  })

  it("renders the Evidence Tray immediately after the Evidence Canvas", () => {
    const factA: AttributeFactRow = {
      id: "fact-a",
      person_mention_id: "mention-a",
      attribute_type: "name",
      raw_value: "Demo Person",
      normalized_value: "Demo Person",
      normalization_method: "identity",
      calendar_system: null,
      identifier_type: null,
      relationship_role: null,
      relationship_person: null,
      source_page: 1,
      source_quote: "Full name: Demo Person",
      source_locator_status: "verified",
      ambiguity_status: "none",
      extraction_model_id: "test-extraction-model",
      created_at: "2026-12-18T09:00:00.000Z",
    }
    const candidate: CandidateWithEvidence = {
      id: "candidate-1",
      caseId: "case-1",
      rankingScore: 12,
      rankingBreakdown: {},
      reviewLabel: null,
      reviewStatus: "needs_review",
      conflictCount: 0,
      explanation: null,
      explanationFactIds: [],
      explanationStatus: "not_generated",
      mentionA: {
        id: "mention-a",
        mentionKey: "a",
        displayName: "Demo Person",
        roleInDocument: "applicant",
        documentId: "document-a",
        documentFilename: "birth-record.pdf",
        facts: [factA],
      },
      mentionB: {
        id: "mention-b",
        mentionKey: "b",
        displayName: "Demo Person",
        roleInDocument: "applicant",
        documentId: "document-b",
        documentFilename: "passport.pdf",
        facts: [],
      },
      evidence: [],
      reviewEvents: [],
    }

    render(
      <CaseWorkspace
        caseId="case-1"
        documents={[]}
        mentions={[]}
        candidates={[candidate]}
        runs={[]}
        auditEvents={[]}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "candidate-1" }))

    const canvas = screen.getByTestId("evidence-canvas")
    const tray = screen.getByRole("region", { name: "Evidence tray" })
    const panel = screen.getByTestId("case-workspace-panel")
    expect(canvas.nextElementSibling).toBe(tray)
    expect(tray.nextElementSibling).toBe(panel)
  })

  it("forwards live cross-examination and decision callbacks to the inspector", () => {
    const onCrossExaminationResult = vi.fn()
    const onDecisionRecorded = vi.fn()
    const candidate: CandidateWithEvidence = {
      id: "candidate-1",
      caseId: "case-1",
      rankingScore: 12,
      rankingBreakdown: {},
      reviewLabel: null,
      reviewStatus: "needs_review",
      conflictCount: 0,
      explanation: null,
      explanationFactIds: [],
      explanationStatus: "not_generated",
      mentionA: {
        id: "mention-a",
        mentionKey: "a",
        displayName: "Demo Person",
        roleInDocument: "applicant",
        documentId: "document-a",
        documentFilename: "birth-record.pdf",
        facts: [],
      },
      mentionB: {
        id: "mention-b",
        mentionKey: "b",
        displayName: "Demo Person",
        roleInDocument: "applicant",
        documentId: "document-b",
        documentFilename: "passport.pdf",
        facts: [],
      },
      evidence: [],
      reviewEvents: [],
    }

    render(
      <CaseWorkspace
        caseId="case-1"
        documents={[]}
        mentions={[]}
        candidates={[candidate]}
        runs={[]}
        auditEvents={[]}
        onCrossExaminationResult={onCrossExaminationResult}
        onDecisionRecorded={onDecisionRecorded}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "candidate-1" }))

    const selectedProps = candidateInspectorProps.at(-1)
    selectedProps?.onCrossExaminationResult?.("candidate-1", "valid")
    selectedProps?.onDecisionRecorded?.(
      "candidate-1",
      "rejected_by_reviewer"
    )

    expect(onCrossExaminationResult).toHaveBeenCalledWith(
      "candidate-1",
      "valid"
    )
    expect(onDecisionRecorded).toHaveBeenCalledWith(
      "candidate-1",
      "rejected_by_reviewer"
    )
  })
})
