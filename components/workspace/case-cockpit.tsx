"use client"

/**
 * Client cockpit coordinating the live reviewer workflow. Server data stays
 * loaded by the page; this wrapper owns only ephemeral interaction state:
 * selected candidate, cross-examination presence, recorded decisions, and the
 * shared analysis-run hook used by both the header action and process controls.
 */

import { useState } from "react"
import { Loader2Icon, PlayIcon } from "lucide-react"

import { AskCasePanel } from "@/components/ask/ask-case-panel"
import { DeleteCaseDialog } from "@/components/cases/delete-case-dialog"
import { ChecklistPanel } from "@/components/checklists/checklist-panel"
import { DocumentReusePanel } from "@/components/evidence/document-reuse-panel"
import { EvidenceMatrixPanel } from "@/components/evidence/evidence-matrix-panel"
import { AdaptiveFollowUpPanel } from "@/components/intake/adaptive-follow-up-panel"
import { IntakePanel } from "@/components/intake/intake-panel"
import { PreparationPanel } from "@/components/preparation/preparation-panel"
import { QaPanel } from "@/components/qa/qa-panel"
import { RedTeamPanel } from "@/components/reviews/red-team-panel"
import { AiTrustPanel } from "@/components/trust/ai-trust-panel"
import { Button } from "@/components/ui/button"
import { CaseCockpitHeader } from "@/components/workspace/case-cockpit-header"
import { CaseWorkspace } from "@/components/workspace/case-workspace"
import { ExportCenter } from "@/components/workspace/export-center"
import { GuidedWorkflowStrip } from "@/components/workspace/guided-workflow-strip"
import { ReviewPacketButton } from "@/components/workspace/review-packet-button"
import { useProcessRun } from "@/hooks/use-process-run"
import type { DocumentReuseAlert } from "@/lib/document-reuse/detect"
import type { Playbook } from "@/lib/playbooks/catalog"
import type { AiTelemetry } from "@/lib/telemetry/types"
import type {
  AuditEventItem,
  CandidateWithEvidence,
  CaseQuestionRow,
  CaseRow,
  ChecklistItemRow,
  ClientRow,
  DocumentRow,
  DocumentVersionRow,
  IntakeAnswerRow,
  IntakeFollowUpRoundRow,
  IntakeSessionRow,
  MentionWithFacts,
  QaFindingRow,
  ProcessingRunRow,
  RedTeamReviewRow,
  ReviewStatus,
} from "@/lib/types"

export interface CaseCockpitProps {
  readonly caseRow: CaseRow
  readonly documents: readonly DocumentRow[]
  readonly mentions: readonly MentionWithFacts[]
  readonly candidates: readonly CandidateWithEvidence[]
  readonly runs: readonly ProcessingRunRow[]
  readonly auditEvents: readonly AuditEventItem[]
  readonly initialCrossExaminationCandidateIds?: readonly string[]
  readonly checklist?: {
    readonly client: ClientRow | null
    readonly items: readonly ChecklistItemRow[]
  }
  readonly documentVersions?: readonly DocumentVersionRow[]
  readonly qaFindings?: readonly QaFindingRow[]
  readonly caseQuestions?: readonly CaseQuestionRow[]
  readonly followUpRounds?: readonly IntakeFollowUpRoundRow[]
  readonly redTeamReviews?: readonly RedTeamReviewRow[]
  readonly documentReuseAlerts?: readonly DocumentReuseAlert[]
  readonly telemetry?: AiTelemetry
  readonly intake?: {
    readonly playbook: Playbook
    readonly session: IntakeSessionRow | null
    readonly answers: readonly IntakeAnswerRow[]
  }
}

export function CaseCockpit({
  caseRow,
  documents,
  mentions,
  candidates,
  runs,
  auditEvents,
  initialCrossExaminationCandidateIds = [],
  checklist,
  documentVersions,
  qaFindings,
  caseQuestions,
  followUpRounds,
  redTeamReviews,
  documentReuseAlerts,
  telemetry,
  intake,
}: CaseCockpitProps) {
  const runState = useProcessRun(caseRow.id)
  const [forceReprocess, setForceReprocess] = useState(false)
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null
  )
  const [crossExaminationCandidateIds, setCrossExaminationCandidateIds] =
    useState<ReadonlySet<string>>(
      () => new Set(initialCrossExaminationCandidateIds)
    )
  const [decisionStatusByCandidateId, setDecisionStatusByCandidateId] =
    useState<Readonly<Record<string, ReviewStatus>>>({})

  const conflictCount = candidates.reduce(
    (total, candidate) => total + candidate.conflictCount,
    0
  )
  const latestRun = runs[0] ?? null
  const hasUsableRun =
    runs.some(
      (run) => run.status === "completed" || run.status === "partial"
    ) ||
    runState.summary?.status === "completed" ||
    runState.summary?.status === "partial"

  const selectedCandidate =
    candidates.find((candidate) => candidate.id === selectedCandidateId) ?? null
  const selectedCandidateReviewStatus =
    selectedCandidate === null
      ? null
      : (decisionStatusByCandidateId[selectedCandidate.id] ??
        selectedCandidate.reviewStatus)
  const selectedCandidateHasDecision =
    selectedCandidateReviewStatus !== null &&
    selectedCandidateReviewStatus !== "needs_review"
  const hasCrossExamination =
    selectedCandidateId !== null &&
    crossExaminationCandidateIds.has(selectedCandidateId)

  const canRunAnalysis = !runState.isRunning && documents.length > 0

  function handleCrossExaminationResult(candidateId: string) {
    setCrossExaminationCandidateIds((previous) => {
      if (previous.has(candidateId)) return previous
      const next = new Set(previous)
      next.add(candidateId)
      return next
    })
  }

  function handleDecisionRecorded(candidateId: string, status: ReviewStatus) {
    setDecisionStatusByCandidateId((previous) => ({
      ...previous,
      [candidateId]: status,
    }))
  }

  return (
    <>
      <CaseCockpitHeader
        caseRow={caseRow}
        documentCount={documents.length}
        candidateCount={candidates.length}
        conflictCount={conflictCount}
        latestRun={latestRun}
      >
        <Button
          type="button"
          disabled={!canRunAnalysis}
          aria-busy={runState.isRunning}
          onClick={() => void runState.startRun({ forceReprocess })}
        >
          {runState.isRunning ? (
            <>
              <Loader2Icon className="animate-spin" aria-hidden="true" />
              Running analysis…
            </>
          ) : (
            <>
              <PlayIcon aria-hidden="true" />
              Run analysis
            </>
          )}
        </Button>
        <ReviewPacketButton caseId={caseRow.id} />
        <ExportCenter caseId={caseRow.id} />
        <DeleteCaseDialog
          caseId={caseRow.id}
          caseTitle={caseRow.title}
          redirectAfterDelete
        />
      </CaseCockpitHeader>

      <GuidedWorkflowStrip
        documentCount={documents.length}
        candidateCount={candidates.length}
        hasUsableRun={hasUsableRun}
        selectedCandidateId={selectedCandidateId}
        hasCrossExamination={hasCrossExamination}
        selectedCandidateHasDecision={selectedCandidateHasDecision}
      />

      {intake !== undefined ? (
        <>
          <IntakePanel
            caseId={caseRow.id}
            playbook={intake.playbook}
            session={intake.session}
            answers={intake.answers}
          />
          <EvidenceMatrixPanel
            playbook={intake.playbook}
            answers={intake.answers}
            documents={documents}
            mentions={mentions}
          />
        </>
      ) : null}

      {followUpRounds !== undefined ? (
        <AdaptiveFollowUpPanel
          caseId={caseRow.id}
          rounds={followUpRounds}
          hasAnswers={(intake?.answers.length ?? 0) > 0}
        />
      ) : null}

      {documentReuseAlerts !== undefined ? (
        <DocumentReusePanel alerts={documentReuseAlerts} />
      ) : null}

      {caseQuestions !== undefined ? (
        <AskCasePanel
          caseId={caseRow.id}
          initialQuestions={caseQuestions}
        />
      ) : null}

      {checklist !== undefined ? (
        <ChecklistPanel
          caseId={caseRow.id}
          client={checklist.client}
          items={checklist.items}
          documents={documents}
        />
      ) : null}

      {checklist !== undefined && documentVersions !== undefined ? (
        <PreparationPanel
          caseId={caseRow.id}
          documents={documents}
          versions={documentVersions}
        />
      ) : null}

      {checklist !== undefined && qaFindings !== undefined ? (
        <QaPanel
          caseId={caseRow.id}
          findings={qaFindings}
          documents={documents.map((document) => ({
            id: document.id,
            filename: document.filename,
          }))}
          checklistItems={checklist.items.map((item) => ({
            id: item.id,
            title: item.title,
          }))}
        />
      ) : null}

      {redTeamReviews !== undefined ? (
        <RedTeamPanel
          caseId={caseRow.id}
          reviews={redTeamReviews}
          checklistItems={checklist?.items ?? []}
          qaFindings={qaFindings ?? []}
        />
      ) : null}

      {telemetry !== undefined ? (
        <AiTrustPanel telemetry={telemetry} />
      ) : null}

      <CaseWorkspace
        caseId={caseRow.id}
        documents={documents}
        mentions={mentions}
        candidates={candidates}
        runs={runs}
        auditEvents={auditEvents}
        selectedCandidateId={selectedCandidateId}
        onSelectCandidate={setSelectedCandidateId}
        runState={runState}
        forceReprocess={forceReprocess}
        onForceReprocessChange={setForceReprocess}
        showRunButton={false}
        onCrossExaminationResult={handleCrossExaminationResult}
        onDecisionRecorded={handleDecisionRecorded}
      />
    </>
  )
}
