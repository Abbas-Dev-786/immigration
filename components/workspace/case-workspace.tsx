"use client"

/**
 * Case workspace orchestrator: owns candidate selection so a graph edge click
 * or a table row opens the same inspector. The responsive layout is delegated
 * to WorkspaceShell and the evidence views share one EvidenceCanvas control.
 */

import { useState } from "react"

import { AuditTimeline } from "@/components/workspace/audit-timeline"
import { buildCandidateFactsById } from "@/components/workspace/candidate-detail"
import { CandidateInspector } from "@/components/workspace/candidate-inspector"
import { CandidateTable } from "@/components/workspace/candidate-table"
import { CaseWorkspacePanel } from "@/components/workspace/case-workspace-panel"
import { EvidenceCanvas } from "@/components/workspace/evidence-canvas"
import { EvidenceGraph } from "@/components/workspace/evidence-graph"
import { RunHistory } from "@/components/workspace/run-history"
import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import type {
  AuditEventItem,
  CandidateWithEvidence,
  DocumentRow,
  MentionWithFacts,
  ProcessingRunRow,
} from "@/lib/types"

export interface CaseWorkspaceProps {
  readonly caseId: string
  readonly documents: readonly DocumentRow[]
  readonly mentions: readonly MentionWithFacts[]
  readonly candidates: readonly CandidateWithEvidence[]
  readonly runs: readonly ProcessingRunRow[]
  readonly auditEvents: readonly AuditEventItem[]
}

export function CaseWorkspace({
  caseId,
  documents,
  mentions,
  candidates,
  runs,
  auditEvents,
}: CaseWorkspaceProps) {
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null
  )

  const selectedCandidate =
    candidates.find((candidate) => candidate.id === selectedCandidateId) ?? null
  const selectedFactsById = buildCandidateFactsById(selectedCandidate)

  return (
    <WorkspaceShell
      inspector={
        <CandidateInspector
          candidate={selectedCandidate}
          factsById={selectedFactsById}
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
            onSelectCandidate={setSelectedCandidateId}
          />
        }
        candidates={
          <CandidateTable
            candidates={candidates}
            selectedCandidateId={selectedCandidateId}
            onSelectCandidate={setSelectedCandidateId}
          />
        }
        audit={<AuditTimeline events={auditEvents} candidates={candidates} />}
      />

      <CaseWorkspacePanel caseId={caseId} documents={documents} />
      <RunHistory runs={runs} />
    </WorkspaceShell>
  )
}
