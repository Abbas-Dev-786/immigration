"use client";

import { useMemo, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";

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
      <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        No candidate links yet. Run analysis to reconcile the documents.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Pair
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              <button
                type="button"
                className="inline-flex items-center gap-1 font-medium hover:text-foreground"
                onClick={() => setDescending((value) => !value)}
                aria-label="Sort by match ranking score"
              >
                Match ranking score
                {descending ? (
                  <ArrowDownIcon className="size-3" aria-hidden="true" />
                ) : (
                  <ArrowUpIcon className="size-3" aria-hidden="true" />
                )}
              </button>
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Evidence label
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Conflicts
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Review status
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((candidate) => {
            const isSelected = candidate.id === selectedCandidateId;
            return (
              <tr
                key={candidate.id}
                className={cn(
                  "border-t transition-colors",
                  isSelected ? "bg-muted/60" : "hover:bg-muted/30",
                )}
              >
                <td className="px-3 py-2">
                  <button
                    type="button"
                    className="text-left font-medium underline-offset-4 hover:underline"
                    onClick={() => onSelectCandidate(candidate.id)}
                    aria-pressed={isSelected}
                  >
                    {shortDocumentLabel(candidate.mentionA.documentFilename)} ↔{" "}
                    {shortDocumentLabel(candidate.mentionB.documentFilename)}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {candidate.mentionA.documentFilename} ↔{" "}
                      {candidate.mentionB.documentFilename}
                    </span>
                  </button>
                </td>
                <td className="px-3 py-2 font-mono">{candidate.rankingScore.toFixed(1)}</td>
                <td className="px-3 py-2">
                  <ReviewLabelBadge label={candidate.reviewLabel} />
                </td>
                <td className="px-3 py-2">
                  {candidate.conflictCount > 0 ? (
                    <span className="font-medium text-red-700 dark:text-red-300">
                      {candidate.conflictCount}
                    </span>
                  ) : (
                    "0"
                  )}
                </td>
                <td className="px-3 py-2">
                  <ReviewStatusBadge status={candidate.reviewStatus} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
