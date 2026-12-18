"use client";

/**
 * Right-hand candidate panel: provisional-hypothesis header, ranking score +
 * transparent breakdown, side-by-side attribute comparison with quotes, the
 * AI-generated summary (grounded + labelled), human review controls and the
 * candidate's review history.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2Icon, ScaleIcon, SparklesIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToastManager } from "@/components/ui/toast";
import { AttributeComparison } from "@/components/workspace/attribute-comparison";
import { CrossExaminationPanel } from "@/components/workspace/cross-examination-panel";
import { ReviewControls } from "@/components/workspace/review-controls";
import {
  ComparisonStateBadge,
  ReviewLabelBadge,
  ReviewStatusBadge,
} from "@/components/workspace/state-badge";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import {
  formatComparisonMethod,
  getAttributeGroupLabel,
  getReviewActionLabel,
  getReviewStatusLabel,
  shortDocumentLabel,
} from "@/lib/labels";
import { readRankingBreakdown } from "@/lib/reconciliation/breakdown";
import type {
  AttributeFactRow,
  CandidateWithEvidence,
  ComparisonStatus,
  ExplanationResponse,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const COMPARISON_STATES: readonly string[] = [
  "agree",
  "possible_equivalent",
  "conflict",
  "missing",
  "not_comparable",
];

function toComparisonStatus(state: string): ComparisonStatus {
  return COMPARISON_STATES.includes(state) ? (state as ComparisonStatus) : "missing";
}

export interface CandidateDetailProps {
  readonly candidate: CandidateWithEvidence | null;
}

export function CandidateDetail({ candidate }: CandidateDetailProps) {
  const router = useRouter();
  const toastManager = useToastManager();
  const [explanationPending, setExplanationPending] = useState(false);

  if (candidate === null) {
    return (
      <Card size="sm" className="xl:sticky xl:top-4" aria-label="Candidate details">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ScaleIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            Candidate details
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
          <p>
            Select a candidate link — click an edge in the evidence graph or a row in the
            Candidates tab — to inspect its evidence, ranking breakdown and review history.
          </p>
          <p className="text-xs">
            Every edge is a provisional hypothesis until a reviewer records a decision. No
            records are merged automatically.
          </p>
        </CardContent>
      </Card>
    );
  }

  const breakdown = readRankingBreakdown(candidate.rankingBreakdown);
  const factsById = new Map<string, AttributeFactRow>();
  for (const fact of [...candidate.mentionA.facts, ...candidate.mentionB.facts]) {
    factsById.set(fact.id, fact);
  }

  const pairTitle = `${shortDocumentLabel(candidate.mentionA.documentFilename)} ↔ ${shortDocumentLabel(candidate.mentionB.documentFilename)}`;
  const hasExplanation =
    candidate.explanationStatus === "valid" &&
    candidate.explanation !== null &&
    candidate.explanation.trim().length > 0;

  async function handleGenerateExplanation() {
    if (candidate === null || explanationPending) return;
    setExplanationPending(true);
    try {
      const result = await apiRequest<ExplanationResponse>(
        `/api/candidates/${candidate.id}/explain`,
        { method: "POST" },
      );
      if (result.candidate.explanationStatus === "valid") {
        toastManager.add({ title: "AI-generated summary updated", type: "success" });
      } else if (result.candidate.explanationStatus === "rejected") {
        toastManager.add({
          title: "Summary rejected",
          description: "The generated summary cited unsupported evidence and was discarded.",
          type: "warning",
        });
      } else {
        toastManager.add({
          title: "No summary generated",
          description: "The model call failed; deterministic results remain available.",
          type: "warning",
        });
      }
      router.refresh();
    } catch (error) {
      toastManager.add({
        title: "Could not generate a summary",
        description: error instanceof ApiClientError ? error.message : "Try again in a moment.",
        type: "error",
      });
    } finally {
      setExplanationPending(false);
    }
  }

  return (
    <Card size="sm" className="xl:sticky xl:top-4" aria-label="Candidate details">
      <CardHeader className="gap-2">
        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          Candidate link · provisional hypothesis
        </p>
        <CardTitle className="text-lg">{pairTitle}</CardTitle>
        <p className="text-xs text-muted-foreground">
          {candidate.mentionA.documentFilename} ↔ {candidate.mentionB.documentFilename}
        </p>
        <p className="text-xs text-muted-foreground">
          {candidate.mentionA.displayName ?? "Unnamed mention"} ↔{" "}
          {candidate.mentionB.displayName ?? "Unnamed mention"}
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <ReviewStatusBadge status={candidate.reviewStatus} />
          <ReviewLabelBadge label={candidate.reviewLabel} />
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <div className="flex items-end justify-between gap-3 rounded-2xl border p-3">
          <div>
            <p className="text-xs text-muted-foreground">Match ranking score</p>
            <p className="text-3xl font-semibold tracking-tight">
              {candidate.rankingScore.toFixed(1)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Priority for review — not a probability of identity
            </p>
          </div>
          <div className="text-right text-xs text-muted-foreground">
            <p>Coverage {breakdown.coverage !== null ? `${Math.round(breakdown.coverage * 100)}%` : "—"}</p>
            <p>Conflicts {candidate.conflictCount}</p>
            <p className="font-mono text-[10px]">{breakdown.configVersion ?? "ranking"}</p>
          </div>
        </div>

        {candidate.conflictCount > 0 ? (
          <Alert variant="destructive">
            <AlertTitle>
              {candidate.conflictCount} explicit conflict{candidate.conflictCount === 1 ? "" : "s"}
            </AlertTitle>
            <AlertDescription>
              Conflicting attributes must be reviewed before accepting this link.
            </AlertDescription>
          </Alert>
        ) : null}

        <section aria-label="Ranking breakdown" className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Score breakdown</h3>
          {breakdown.groups.map((group) => {
            const state = toComparisonStatus(group.state);
            const ratio = group.weight > 0 ? Math.min(1, group.earned / group.weight) : 0;
            const available = state === "agree" || state === "possible_equivalent" || state === "conflict";
            return (
              <div key={group.group} className="flex flex-col flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium">{getAttributeGroupLabel(group.group)}</span>
                    <ComparisonStateBadge state={state} />
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground font-mono">
                    {available ? `${group.earned} / ${group.weight}` : `— / ${group.weight}`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      state === "conflict"
                        ? "bg-red-500"
                        : state === "agree"
                          ? "bg-emerald-500"
                          : state === "possible_equivalent"
                            ? "bg-blue-500"
                            : "bg-muted-foreground/30",
                    )}
                    style={{ width: `${Math.round(ratio * 100)}%` }}
                  />
                </div>
                <p className="font-mono text-[10px] text-muted-foreground">
                  {formatComparisonMethod(group.method)}
                </p>
              </div>
            );
          })}
        </section>

        <section aria-label="Evidence comparison" className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Evidence comparison</h3>
          <AttributeComparison candidate={candidate} />
        </section>

        <section aria-label="AI-generated summary" className="flex flex-col gap-2 rounded-2xl border p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <SparklesIcon className="size-4 text-muted-foreground" aria-hidden="true" />
              AI-generated summary
            </h3>
            <Badge variant="outline">AI-generated</Badge>
          </div>

          {hasExplanation && candidate.explanation !== null ? (
            <>
              <p className="text-sm whitespace-pre-line text-foreground">{candidate.explanation}</p>
              {candidate.explanationFactIds.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {candidate.explanationFactIds.map((factId) => {
                    const fact = factsById.get(factId);
                    return (
                      <span
                        key={factId}
                        title={fact?.source_quote ?? undefined}
                        className="rounded-full border bg-muted/60 px-2 py-0.5 text-[11px]"
                      >
                        {fact !== undefined
                          ? `${getAttributeGroupLabel(fact.attribute_type)}: ${fact.raw_value}`
                          : "cited fact"}
                      </span>
                    );
                  })}
                </div>
              ) : null}
            </>
          ) : candidate.explanationStatus === "rejected" ? (
            <p className="text-xs text-muted-foreground">
              The AI summary was rejected because it cited unsupported evidence. The
              deterministic comparison above remains authoritative.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              No AI summary generated yet. Deterministic comparison results are shown above.
            </p>
          )}

          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={explanationPending}
              onClick={() => void handleGenerateExplanation()}
            >
              {explanationPending ? (
                <>
                  <Loader2Icon className="animate-spin" aria-hidden="true" />
                  Generating…
                </>
              ) : (
                <>{hasExplanation ? "Regenerate summary" : "Generate summary"}</>
              )}
            </Button>
          </div>
        </section>

        <CrossExaminationPanel
          key={candidate.id}
          candidateId={candidate.id}
          factsById={factsById}
        />

        <ReviewControls candidateId={candidate.id} reviewStatus={candidate.reviewStatus} />

        {candidate.reviewEvents.length > 0 ? (
          <section aria-label="Review history" className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Review history</h3>
            <ol className="flex flex-col gap-2">
              {candidate.reviewEvents.map((event) => (
                <li key={event.id} className="rounded-xl border p-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{getReviewActionLabel(event.action)}</span>
                    <span className="text-muted-foreground">
                      {event.actorEmail ?? "reviewer"} · {formatDateTime(event.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {getReviewStatusLabel(event.previousStatus as CandidateWithEvidence["reviewStatus"])} →{" "}
                    {getReviewStatusLabel(event.newStatus as CandidateWithEvidence["reviewStatus"])}
                  </p>
                  {event.note !== null ? <p className="mt-1">{event.note}</p> : null}
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <p className="text-[11px] text-muted-foreground">
          Links are provisional hypotheses until reviewed. IdentityGraph does not verify identity or
          make legal determinations.
        </p>
      </CardContent>
    </Card>
  );
}
