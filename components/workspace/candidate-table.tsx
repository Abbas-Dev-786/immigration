"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ListIcon,
  MinusCircleIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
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
import { shortDocumentLabel } from "@/lib/labels";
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
        <Badge variant="outline" className="shrink-0 tabular-nums">
          {`${sorted.length} ${sorted.length === 1 ? "link" : "links"}`}
        </Badge>
      </div>

      <div className="min-w-0 overflow-hidden rounded-3xl border bg-background/40">
        <Table className="text-sm">
          <TableCaption className="sr-only">
            Candidate links ordered by match ranking score
          </TableCaption>
          <TableHeader className="bg-muted/40">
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
                    descending ? "highest first" : "lowest first"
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
          <TableBody>
            {sorted.map((candidate) => {
              const isSelected = candidate.id === selectedCandidateId;
              const filenamePair = `${candidate.mentionA.documentFilename} ↔ ${candidate.mentionB.documentFilename}`;
              const shortPair = `${shortDocumentLabel(
                candidate.mentionA.documentFilename
              )} ↔ ${shortDocumentLabel(candidate.mentionB.documentFilename)}`;

              return (
                <TableRow
                  key={candidate.id}
                  data-state={isSelected ? "selected" : undefined}
                  className={cn(
                    "border-border/70 transition-colors",
                    isSelected
                      ? "bg-primary/5 shadow-[inset_3px_0_0_var(--primary)] hover:bg-primary/[0.07]"
                      : "hover:bg-muted/30"
                  )}
                >
                  <TableCell className="whitespace-normal px-4 py-3 align-top">
                    <button
                      type="button"
                      className="group flex min-w-0 max-w-full flex-col items-start gap-1 rounded-lg text-left outline-offset-4"
                      onClick={() => onSelectCandidate(candidate.id)}
                      aria-pressed={isSelected}
                      title={filenamePair}
                    >
                      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="font-medium text-foreground underline-offset-4 group-hover:underline">
                          {shortPair}
                        </span>
                        {isSelected ? (
                          <Badge
                            variant="secondary"
                            className="h-5 gap-1 px-2 text-[11px]"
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
                  <TableCell className="whitespace-normal px-4 py-3 align-top font-mono text-sm tabular-nums">
                    {candidate.rankingScore.toFixed(1)}
                  </TableCell>
                  <TableCell className="whitespace-normal px-4 py-3 align-top">
                    <ReviewLabelBadge label={candidate.reviewLabel} />
                  </TableCell>
                  <TableCell className="whitespace-normal px-4 py-3 align-top">
                    {candidate.conflictCount > 0 ? (
                      <Badge
                        variant="outline"
                        className="gap-1 border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200"
                      >
                        <AlertTriangleIcon className="size-3" aria-hidden="true" />
                        {`${candidate.conflictCount} ${
                          candidate.conflictCount === 1 ? "conflict" : "conflicts"
                        }`}
                      </Badge>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <MinusCircleIcon className="size-3.5" aria-hidden="true" />
                        No conflicts
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-normal px-4 py-3 align-top">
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
