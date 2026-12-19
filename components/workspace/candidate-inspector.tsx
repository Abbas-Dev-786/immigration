"use client"

/**
 * Right-hand candidate case file. The inspector keeps the reviewer oriented,
 * reveals deterministic evidence progressively, and keeps the human decision
 * primary while AI-generated material remains labelled and non-authoritative.
 */

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon, ScaleIcon, SparklesIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useToastManager } from "@/components/ui/toast"
import { AttributeComparison } from "@/components/workspace/attribute-comparison"
import { CrossExaminationPanel } from "@/components/workspace/cross-examination-panel"
import { InspectorSection } from "@/components/workspace/inspector-section"
import { ReviewControls } from "@/components/workspace/review-controls"
import {
  ComparisonStateBadge,
  ReviewLabelBadge,
  ReviewStatusBadge,
} from "@/components/workspace/state-badge"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import { formatDateTime } from "@/lib/format"
import {
  formatComparisonMethod,
  getAttributeGroupLabel,
  getReviewActionLabel,
  getReviewStatusLabel,
  shortDocumentLabel,
} from "@/lib/labels"
import { readRankingBreakdown } from "@/lib/reconciliation/breakdown"
import type {
  AttributeFactRow,
  CandidateWithEvidence,
  ComparisonStatus,
  ExplanationResponse,
  ReviewStatus,
} from "@/lib/types"
import { cn } from "@/lib/utils"

const COMPARISON_STATES: readonly string[] = [
  "agree",
  "possible_equivalent",
  "conflict",
  "missing",
  "not_comparable",
]

function toComparisonStatus(state: string): ComparisonStatus {
  return COMPARISON_STATES.includes(state)
    ? (state as ComparisonStatus)
    : "missing"
}

export interface CandidateInspectorProps {
  readonly candidate: CandidateWithEvidence | null
  readonly factsById: ReadonlyMap<string, AttributeFactRow>
  readonly onCrossExaminationResult?: (
    candidateId: string,
    status: "valid" | "rejected" | "not_generated"
  ) => void
  readonly onDecisionRecorded?: (
    candidateId: string,
    status: ReviewStatus
  ) => void
}

export function CandidateInspector({
  candidate,
  factsById,
  onCrossExaminationResult,
  onDecisionRecorded,
}: CandidateInspectorProps) {
  if (candidate === null) {
    return (
      <Card
        size="sm"
        role="group"
        aria-label="Candidate details"
        className="w-full min-w-0 max-w-full lg:sticky lg:top-4"
      >
        <CardHeader className="gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl border bg-muted/50">
              <ScaleIcon
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <CardTitle className="text-base">Candidate inspector</CardTitle>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Select a candidate link to inspect its evidence, run a
                cross-examination, and record a decision.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-xs text-muted-foreground">
          <p>Click an edge in the Graph or a row in Candidates.</p>
          <p>
            Every link is a provisional hypothesis until a reviewer records a
            decision. No records are merged automatically.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <CandidateInspectorContent
      key={candidate.id}
      candidate={candidate}
      factsById={factsById}
      onCrossExaminationResult={onCrossExaminationResult}
      onDecisionRecorded={onDecisionRecorded}
    />
  )
}

function CandidateInspectorContent({
  candidate,
  factsById,
  onCrossExaminationResult,
  onDecisionRecorded,
}: {
  readonly candidate: CandidateWithEvidence
  readonly factsById: ReadonlyMap<string, AttributeFactRow>
  readonly onCrossExaminationResult?: (
    candidateId: string,
    status: "valid" | "rejected" | "not_generated"
  ) => void
  readonly onDecisionRecorded?: (
    candidateId: string,
    status: ReviewStatus
  ) => void
}) {
  const router = useRouter()
  const toastManager = useToastManager()
  const [explanationPending, setExplanationPending] = useState(false)

  const breakdown = readRankingBreakdown(candidate.rankingBreakdown)
  const pairTitle = `${shortDocumentLabel(candidate.mentionA.documentFilename)} ↔ ${shortDocumentLabel(
    candidate.mentionB.documentFilename
  )}`
  const hasExplanation =
    candidate.explanationStatus === "valid" &&
    candidate.explanation !== null &&
    candidate.explanation.trim().length > 0

  async function handleGenerateExplanation() {
    if (explanationPending) return
    setExplanationPending(true)
    try {
      const result = await apiRequest<ExplanationResponse>(
        `/api/candidates/${candidate.id}/explain`,
        { method: "POST" }
      )
      if (result.candidate.explanationStatus === "valid") {
        toastManager.add({
          title: "AI-generated summary updated",
          type: "success",
        })
      } else if (result.candidate.explanationStatus === "rejected") {
        toastManager.add({
          title: "Summary rejected",
          description:
            "The generated summary cited unsupported evidence and was discarded.",
          type: "warning",
        })
      } else {
        toastManager.add({
          title: "No summary generated",
          description:
            "The model call failed; deterministic results remain available.",
          type: "warning",
        })
      }
      router.refresh()
    } catch (error) {
      toastManager.add({
        title: "Could not generate a summary",
        description:
          error instanceof ApiClientError
            ? error.message
            : "Try again in a moment.",
        type: "error",
      })
    } finally {
      setExplanationPending(false)
    }
  }

  return (
    <Card
      size="sm"
      role="group"
      aria-label="Candidate details"
      className="w-full min-w-0 max-w-full lg:sticky lg:top-4"
    >
      <CardHeader className="gap-3">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
          <CardTitle className="min-w-0 text-base leading-snug font-semibold tracking-tight break-words">
            {pairTitle}
          </CardTitle>
          <Badge variant="outline" className="shrink-0">
            Provisional link
          </Badge>
        </div>
        <p className="text-xs leading-relaxed [overflow-wrap:anywhere] text-muted-foreground">
          {candidate.mentionA.documentFilename} ↔{" "}
          {candidate.mentionB.documentFilename}
        </p>
        <p className="text-xs leading-relaxed [overflow-wrap:anywhere] text-muted-foreground">
          {candidate.mentionA.displayName ?? "Unnamed mention"} ↔{" "}
          {candidate.mentionB.displayName ?? "Unnamed mention"}
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <ReviewStatusBadge status={candidate.reviewStatus} />
          <ReviewLabelBadge label={candidate.reviewLabel} />
        </div>
      </CardHeader>

      <CardContent>
        <InspectorSection
          id="candidate-verdict"
          title="Verdict"
          description="Ranking signals and conflicts for this provisional link."
          defaultOpen
        >
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 rounded-xl bg-muted/25 p-3 sm:grid-cols-[auto_1fr] sm:items-center">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  Match ranking score
                </p>
                <p className="text-3xl font-semibold tracking-tight tabular-nums">
                  {candidate.rankingScore.toFixed(1)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Priority for review — not a probability of identity
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                <p>
                  Coverage{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {breakdown.coverage !== null
                      ? `${Math.round(breakdown.coverage * 100)}%`
                      : "—"}
                  </span>
                </p>
                <p>
                  Conflicts{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {candidate.conflictCount}
                  </span>
                </p>
                <p className="col-span-2">
                  Ranking config{" "}
                  <span className="font-mono text-[11px] break-all text-foreground">
                    {breakdown.configVersion ?? "ranking"}
                  </span>
                </p>
              </div>
            </div>

            {candidate.conflictCount > 0 ? (
              <Alert variant="destructive">
                <AlertTitle>
                  {candidate.conflictCount} explicit conflict
                  {candidate.conflictCount === 1 ? "" : "s"}
                </AlertTitle>
                <AlertDescription>
                  Conflicting attributes must be reviewed before accepting this
                  link.
                </AlertDescription>
              </Alert>
            ) : null}

            <section
              aria-label="Ranking breakdown"
              className="flex flex-col gap-3"
            >
              <h4 className="text-sm font-semibold">Score breakdown</h4>
              <div className="flex flex-col gap-3">
                {breakdown.groups.map((group) => {
                  const state = toComparisonStatus(group.state)
                  const ratio =
                    group.weight > 0
                      ? Math.min(1, group.earned / group.weight)
                      : 0
                  const available =
                    state === "agree" ||
                    state === "possible_equivalent" ||
                    state === "conflict"
                  return (
                    <div
                      key={group.group}
                      className="flex min-w-0 flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="font-medium break-words">
                            {getAttributeGroupLabel(group.group)}
                          </span>
                          <ComparisonStateBadge state={state} />
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                          {available
                            ? `${group.earned} / ${group.weight}`
                            : `— / ${group.weight}`}
                        </span>
                      </div>
                      <div
                        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                        aria-hidden="true"
                      >
                        <div
                          className={cn(
                            "h-full rounded-full",
                            state === "conflict"
                              ? "bg-red-500"
                              : state === "agree"
                                ? "bg-emerald-500"
                                : state === "possible_equivalent"
                                  ? "bg-blue-500"
                                  : "bg-muted-foreground/30"
                          )}
                          style={{ width: `${Math.round(ratio * 100)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {formatComparisonMethod(group.method)}
                      </p>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>
        </InspectorSection>

        <InspectorSection
          id="candidate-evidence"
          title="Evidence comparison"
          description="Deterministic facts extracted from both records."
          defaultOpen
        >
          <div className="flex flex-col gap-4">
            <AttributeComparison candidate={candidate} />

            <section
              aria-label="AI-generated summary"
              className="flex flex-col gap-3 border-t pt-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-sm font-semibold">
                  <SparklesIcon
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  AI-generated summary
                </h4>
                <Badge variant="outline">AI-generated</Badge>
              </div>

              {hasExplanation && candidate.explanation !== null ? (
                <>
                  <p className="text-sm leading-relaxed [overflow-wrap:anywhere] break-words whitespace-pre-line text-foreground">
                    {candidate.explanation}
                  </p>
                  {candidate.explanationFactIds.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {candidate.explanationFactIds.map((factId) => {
                        const fact = factsById.get(factId)
                        return (
                          <span
                            key={factId}
                            title={fact?.source_quote ?? undefined}
                            className="inline-flex max-w-full flex-wrap rounded-full border bg-muted/60 px-2 py-0.5 text-[11px] break-words"
                          >
                            {fact !== undefined
                              ? `${getAttributeGroupLabel(fact.attribute_type)}: ${fact.raw_value}`
                              : "cited fact"}
                          </span>
                        )
                      })}
                    </div>
                  ) : null}
                </>
              ) : candidate.explanationStatus === "rejected" ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  The AI summary was rejected because it cited unsupported
                  evidence. The deterministic comparison above remains
                  authoritative.
                </p>
              ) : (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  No AI summary generated yet. Deterministic comparison results
                  are shown above.
                </p>
              )}

              <div aria-live="polite">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={explanationPending}
                  onClick={() => void handleGenerateExplanation()}
                >
                  {explanationPending ? (
                    <>
                      <Loader2Icon
                        className="animate-spin"
                        aria-hidden="true"
                      />
                      Generating…
                    </>
                  ) : (
                    <>
                      {hasExplanation
                        ? "Regenerate summary"
                        : "Generate summary"}
                    </>
                  )}
                </Button>
              </div>
            </section>
          </div>
        </InspectorSection>

        <InspectorSection
          id="candidate-courtroom"
          title="Courtroom"
          description="Grounded adversarial review of the evidence."
          defaultOpen
        >
          <CrossExaminationPanel
            key={candidate.id}
            candidateId={candidate.id}
            factsById={factsById}
            {...(onCrossExaminationResult !== undefined
              ? {
                  onResult: (result: {
                    readonly candidateId: string
                    readonly status: "valid" | "rejected" | "not_generated"
                  }) =>
                    onCrossExaminationResult(result.candidateId, result.status),
                }
              : {})}
          />
        </InspectorSection>

        <InspectorSection
          id="candidate-decision"
          title="Human decision"
          description="The human reviewer decides the outcome."
          defaultOpen
        >
          <ReviewControls
            key={candidate.id}
            candidateId={candidate.id}
            reviewStatus={candidate.reviewStatus}
            {...(onDecisionRecorded !== undefined
              ? {
                  onDecisionRecorded: (status: ReviewStatus) =>
                    onDecisionRecorded(candidate.id, status),
                }
              : {})}
          />
        </InspectorSection>

        <InspectorSection
          id="candidate-history"
          title="Review history"
          description="Chronological human decisions for this link."
        >
          {candidate.reviewEvents.length > 0 ? (
            <ol className="flex flex-col gap-2">
              {candidate.reviewEvents.map((event) => (
                <li key={event.id} className="rounded-xl border p-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      {getReviewActionLabel(event.action)}
                    </span>
                    <span className="min-w-0 [overflow-wrap:anywhere] break-words text-muted-foreground">
                      {event.actorEmail ?? "reviewer"} ·{" "}
                      <time dateTime={event.createdAt}>
                        {formatDateTime(event.createdAt)}
                      </time>
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {getReviewStatusLabel(
                      event.previousStatus as CandidateWithEvidence["reviewStatus"]
                    )}{" "}
                    →{" "}
                    {getReviewStatusLabel(
                      event.newStatus as CandidateWithEvidence["reviewStatus"]
                    )}
                  </p>
                  {event.note !== null ? (
                    <p className="mt-1 leading-relaxed break-words">
                      {event.note}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-muted-foreground">
              No human decisions recorded for this candidate link yet.
            </p>
          )}
        </InspectorSection>

        <p className="pt-4 text-[11px] leading-relaxed text-muted-foreground">
          Links are provisional hypotheses until reviewed. IdentityGraph does
          not verify identity or make legal determinations.
        </p>
      </CardContent>
    </Card>
  )
}
