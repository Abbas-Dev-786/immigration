"use client"

/**
 * Case workspace orchestrator: owns candidate selection when used standalone,
 * or follows the cockpit's controlled selection. The responsive layout is
 * delegated to WorkspaceShell and the evidence views share one EvidenceCanvas.
 */

import { useState } from "react"

import { AuditTimeline } from "@/components/workspace/audit-timeline"
import { buildCandidateFactsById } from "@/components/workspace/candidate-detail"
import { CandidateInspector } from "@/components/workspace/candidate-inspector"
import { CandidateTable } from "@/components/workspace/candidate-table"
import { CaseWorkspacePanel } from "@/components/workspace/case-workspace-panel"
import { EvidenceCanvas } from "@/components/workspace/evidence-canvas"
import { EvidenceGraph } from "@/components/workspace/evidence-graph"
import { EvidenceTray } from "@/components/workspace/evidence-tray"
import { RunHistory } from "@/components/workspace/run-history"
import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import type { ProcessRunState } from "@/hooks/use-process-run"
import type {
  AuditEventItem,
  CandidateWithEvidence,
  CrossExaminationStatus,
  DocumentRow,
  MentionWithFacts,
  ProcessingRunRow,
  ReviewStatus,
} from "@/lib/types"

export interface CaseWorkspaceProps {
  readonly caseId: string
  readonly documents: readonly DocumentRow[]
  readonly mentions: readonly MentionWithFacts[]
  readonly candidates: readonly CandidateWithEvidence[]
  readonly runs: readonly ProcessingRunRow[]
  readonly auditEvents: readonly AuditEventItem[]
  readonly selectedCandidateId?: string | null
  readonly onSelectCandidate?: (candidateId: string) => void
  readonly runState?: ProcessRunState
  readonly forceReprocess?: boolean
  readonly onForceReprocessChange?: (checked: boolean) => void
  readonly showRunButton?: boolean
  readonly onCrossExaminationResult?: (
    candidateId: string,
    status: CrossExaminationStatus
  ) => void
  readonly onDecisionRecorded?: (
    candidateId: string,
    status: ReviewStatus
  ) => void
}

interface EvidenceTrayState {
  readonly candidateId: string
  readonly open: boolean
}

export function CaseWorkspace({
  caseId,
  documents,
  mentions,
  candidates,
  runs,
  auditEvents,
  selectedCandidateId: controlledSelectedCandidateId,
  onSelectCandidate,
  runState,
  forceReprocess: controlledForceReprocess,
  onForceReprocessChange,
  showRunButton = true,
  onCrossExaminationResult,
  onDecisionRecorded,
}: CaseWorkspaceProps) {
  const [internalSelectedCandidateId, setInternalSelectedCandidateId] =
    useState<string | null>(null)
  const [trayState, setTrayState] = useState<EvidenceTrayState | null>(null)
  const [internalForceReprocess, setInternalForceReprocess] = useState(false)

  const selectedCandidateId =
    controlledSelectedCandidateId === undefined
      ? internalSelectedCandidateId
      : controlledSelectedCandidateId
  const selectedCandidate =
    candidates.find((candidate) => candidate.id === selectedCandidateId) ?? null
  const selectedFactsById = buildCandidateFactsById(selectedCandidate)
  const forceReprocess =
    controlledForceReprocess ?? internalForceReprocess
  const handleForceReprocessChange =
    onForceReprocessChange ?? setInternalForceReprocess

  // The tray opens automatically for every newly selected candidate. A
  // reviewer's collapse is remembered only for the candidate they collapsed,
  // so switching candidates can never show a stale or hidden tray.
  const evidenceTrayOpen =
    selectedCandidate === null
      ? false
      : trayState !== null && trayState.candidateId === selectedCandidate.id
        ? trayState.open
        : true

  function handleSelectCandidate(candidateId: string) {
    if (controlledSelectedCandidateId === undefined) {
      setInternalSelectedCandidateId(candidateId)
    }
    onSelectCandidate?.(candidateId)
    setTrayState({ candidateId, open: true })
  }

  function handleEvidenceTrayOpenChange(open: boolean) {
    if (selectedCandidate === null) return
    setTrayState({ candidateId: selectedCandidate.id, open })
  }

  return (
    <WorkspaceShell
      inspector={
        <CandidateInspector
          candidate={selectedCandidate}
          factsById={selectedFactsById}
          onCrossExaminationResult={onCrossExaminationResult}
          onDecisionRecorded={onDecisionRecorded}
        />
      }
    >
      <EvidenceCanvas
        graph={
          <EvidenceGraph
            documents={documents}
            mentions={mentions}
            candidates={candidates}
            selectedCandidateId={selectedCandidateId}
            onSelectCandidate={handleSelectCandidate}
          />
        }
        candidates={
          <CandidateTable
            candidates={candidates}
            selectedCandidateId={selectedCandidateId}
            onSelectCandidate={handleSelectCandidate}
          />
        }
        audit={<AuditTimeline events={auditEvents} candidates={candidates} />}
      />

      <EvidenceTray
        key={selectedCandidate?.id ?? "no-candidate"}
        candidate={selectedCandidate}
        isOpen={evidenceTrayOpen}
        onOpenChange={handleEvidenceTrayOpenChange}
      />

      <CaseWorkspacePanel
        caseId={caseId}
        documents={documents}
        runState={runState}
        forceReprocess={forceReprocess}
        onForceReprocessChange={handleForceReprocessChange}
        showRunButton={showRunButton}
      />
      <RunHistory runs={runs} />
    </WorkspaceShell>
  )
}
