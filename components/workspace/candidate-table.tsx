"use client";

import { useId, useMemo, useState } from "react";
import {
  AlertTriangleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ListIcon,
  MinusCircleIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ReviewLabelBadge, ReviewStatusBadge } from "@/components/workspace/state-badge";
import {
  getReviewLabelTitle,
  getReviewStatusLabel,
  shortDocumentLabel,
} from "@/lib/labels";
import type { CandidateWithEvidence } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface CandidateTableProps {
  readonly candidates: readonly CandidateWithEvidence[];
  readonly selectedCandidateId: string | null;
  readonly onSelectCandidate: (candidateId: string) => void;
}

export function CandidateTable({
  candidates,
  selectedCandidateId,
  onSelectCandidate,
}: CandidateTableProps) {
  const [descending, setDescending] = useState(true);
  const sortStatusId = useId();

  const sorted = useMemo(
    () =>
      [...candidates].sort((a, b) =>
        descending ? b.rankingScore - a.rankingScore : a.rankingScore - b.rankingScore,
      ),
    [candidates, descending],
  );

  if (candidates.length === 0) {
    return (
      <div className="flex min-h-[260px] min-w-0 flex-col items-center justify-center gap-3 rounded-3xl border border-dashed bg-muted/20 p-6 text-center">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-background text-muted-foreground ring-1 ring-foreground/5">
          <ListIcon className="size-5" aria-hidden="true" />
        </span>
        <div className="max-w-sm space-y-1">
          <h3 className="text-sm font-semibold tracking-tight text-foreground">
            No candidate links yet
          </h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Run analysis to reconcile the documents.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold tracking-tight text-foreground">Candidate links</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            Provisional hypotheses ranked by match ranking score. Review each before deciding.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Badge variant="outline" className="shrink-0 tabular-nums">
            {`${sorted.length} ${sorted.length === 1 ? "link" : "links"}`}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="sm:hidden"
            onClick={() => setDescending((value) => !value)}
            aria-label={`Sort score: candidate links by match ranking score, activate to sort ${
              descending ? "lowest first" : "highest first"
            }`}
            aria-describedby={sortStatusId}
          >
            Sort score
            {descending ? (
              <ArrowDownIcon className="size-3" aria-hidden="true" />
            ) : (
              <ArrowUpIcon className="size-3" aria-hidden="true" />
            )}
          </Button>
          <span
            id={sortStatusId}
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="text-xs font-medium text-muted-foreground sm:sr-only"
          >
            {descending ? "Sorted: highest first" : "Sorted: lowest first"}
          </span>
        </div>
      </div>

      <div className="min-w-0 overflow-visible rounded-none border-0 bg-transparent sm:overflow-hidden sm:rounded-3xl sm:border sm:bg-background/40">
        <Table className="block w-full text-sm sm:table">
          <TableCaption className="sr-only">
            Candidate links ordered by match ranking score
          </TableCaption>
          <TableHeader className="hidden sm:table-header-group">
            <TableRow className="hover:bg-transparent">
              <TableHead
                scope="col"
                className="w-[36%] px-4 py-3 text-xs font-medium text-muted-foreground"
              >
                Pair
              </TableHead>
              <TableHead
                scope="col"
                aria-sort={descending ? "descending" : "ascending"}
                className="w-[17%] px-4 py-3 text-xs font-medium text-muted-foreground"
              >
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-md py-1 text-left font-medium transition-colors hover:text-foreground"
                  onClick={() => setDescending((value) => !value)}
                  aria-label={`Sort by match ranking score, ${
                    descending ? "lowest first" : "highest first"
                  }`}
                >
                  Match ranking score
                  {descending ? (
                    <ArrowDownIcon className="size-3" aria-hidden="true" />
                  ) : (
                    <ArrowUpIcon className="size-3" aria-hidden="true" />
                  )}
                </button>
              </TableHead>
              <TableHead
                scope="col"
                className="w-[20%] px-4 py-3 text-xs font-medium text-muted-foreground"
              >
                Evidence label
              </TableHead>
              <TableHead
                scope="col"
                className="w-[12%] px-4 py-3 text-xs font-medium text-muted-foreground"
              >
                Conflicts
              </TableHead>
              <TableHead
                scope="col"
                className="w-[15%] px-4 py-3 text-xs font-medium text-muted-foreground"
              >
                Review status
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="block space-y-3 sm:table-row-group sm:space-y-0">
            {sorted.map((candidate) => {
              const isSelected = candidate.id === selectedCandidateId;
              const filenamePair = `${candidate.mentionA.documentFilename} ↔ ${candidate.mentionB.documentFilename}`;
              const shortPair = `${shortDocumentLabel(
                candidate.mentionA.documentFilename
              )} ↔ ${shortDocumentLabel(candidate.mentionB.documentFilename)}`;
              const evidenceLabelSummary = getReviewLabelTitle(candidate.reviewLabel);
              const statusSummary = getReviewStatusLabel(candidate.reviewStatus);
              const conflictSummary =
                candidate.conflictCount > 0
                  ? `${candidate.conflictCount} ${
                      candidate.conflictCount === 1 ? "conflict" : "conflicts"
                    }`
                  : "No conflicts";

              return (
                <TableRow
                  key={candidate.id}
                  data-state={isSelected ? "selected" : undefined}
                  className={cn(
                    "block rounded-2xl border p-3 transition-colors sm:table-row sm:rounded-none sm:border-x-0 sm:border-t-0 sm:border-b sm:border-border/70 sm:p-0",
                    isSelected
                      ? "border-primary/40 bg-primary/5 shadow-[inset_3px_0_0_var(--primary)] hover:bg-primary/[0.07] data-[state=selected]:bg-primary/5 sm:bg-primary/5 sm:shadow-[inset_3px_0_0_var(--primary)]"
                      : "bg-card shadow-sm hover:bg-muted/30 sm:bg-transparent sm:shadow-none"
                  )}
                >
                  <TableCell className="block whitespace-normal px-0 pb-2 align-top sm:table-cell sm:px-4 sm:py-3">
                    <button
                      type="button"
                      className="group flex min-w-0 max-w-full flex-col items-start gap-1 rounded-lg text-left outline-offset-4"
                      onClick={() => onSelectCandidate(candidate.id)}
                      aria-pressed={isSelected}
                      title={filenamePair}
                    >
                      <span className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                        <span className="min-w-0 max-w-full break-all font-medium text-foreground underline-offset-4 group-hover:underline">
                          {shortPair}
                        </span>
                        {isSelected ? (
                          <Badge
                            variant="secondary"
                            className="h-5 shrink-0 gap-1 px-2 text-[11px]"
                          >
                            <CheckIcon className="size-3" aria-hidden="true" />
                            Selected
                          </Badge>
                        ) : null}
                      </span>
                      <span className="block max-w-full break-all text-xs font-normal leading-relaxed text-muted-foreground">
                        {filenamePair}
                      </span>
                    </button>
                  </TableCell>
                  <TableCell
                    className="flex items-baseline justify-between gap-3 whitespace-normal px-0 py-1.5 align-top font-mono text-sm tabular-nums sm:table-cell sm:px-4 sm:py-3"
                    aria-label={`Match ranking score: ${candidate.rankingScore.toFixed(1)}`}
                  >
                    <span
                      aria-hidden="true"
                      className="font-sans text-xs font-medium text-muted-foreground sm:hidden"
                    >
                      Match ranking score
                    </span>
                    <span>{candidate.rankingScore.toFixed(1)}</span>
                  </TableCell>
                  <TableCell
                    className="flex items-center justify-between gap-3 whitespace-normal px-0 py-1.5 align-top sm:table-cell sm:px-4 sm:py-3"
                    aria-label={`Evidence label: ${evidenceLabelSummary}`}
                  >
                    <span
                      aria-hidden="true"
                      className="text-xs font-medium text-muted-foreground sm:hidden"
                    >
                      Evidence label
                    </span>
                    <ReviewLabelBadge label={candidate.reviewLabel} />
                  </TableCell>
                  <TableCell
                    className="flex items-center justify-between gap-3 whitespace-normal px-0 py-1.5 align-top sm:table-cell sm:px-4 sm:py-3"
                    aria-label={`Conflicts: ${conflictSummary}`}
                  >
                    <span
                      aria-hidden="true"
                      className="text-xs font-medium text-muted-foreground sm:hidden"
                    >
                      Conflicts
                    </span>
                    {candidate.conflictCount > 0 ? (
                      <Badge
                        variant="outline"
                        className="gap-1 border-destructive/30 bg-destructive/10 text-destructive dark:border-destructive/40 dark:bg-destructive/15"
                      >
                        <AlertTriangleIcon className="size-3" aria-hidden="true" />
                        {conflictSummary}
                      </Badge>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <MinusCircleIcon className="size-3.5" aria-hidden="true" />
                        No conflicts
                      </span>
                    )}
                  </TableCell>
                  <TableCell
                    className="flex items-center justify-between gap-3 whitespace-normal px-0 py-1.5 align-top sm:table-cell sm:px-4 sm:py-3"
                    aria-label={`Review status: ${statusSummary}`}
                  >
                    <span
                      aria-hidden="true"
                      className="text-xs font-medium text-muted-foreground sm:hidden"
                    >
                      Review status
                    </span>
                    <ReviewStatusBadge status={candidate.reviewStatus} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
