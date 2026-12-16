import { ComparisonStateBadge } from "@/components/workspace/state-badge";
import { formatComparisonMethod, getAttributeGroupLabel } from "@/lib/labels";
import type { AttributeFactRow, CandidateEvidenceItem, CandidateWithEvidence } from "@/lib/types";
import { cn } from "@/lib/utils";

const GROUP_ORDER = ["name", "dob", "document_id", "place", "relationship"] as const;

function groupRank(attributeType: string): number {
  const index = GROUP_ORDER.indexOf(attributeType as (typeof GROUP_ORDER)[number]);
  return index === -1 ? GROUP_ORDER.length : index;
}

function evidenceReason(details: CandidateEvidenceItem["details"]): string | null {
  if (typeof details !== "object" || details === null || Array.isArray(details)) return null;
  const reason = (details as { reason?: unknown }).reason;
  return typeof reason === "string" ? reason : null;
}

interface FactColumnProps {
  readonly side: "A" | "B";
  readonly filename: string;
  readonly role: string | null;
  readonly fact: AttributeFactRow | undefined;
}

function FactColumn({ side, filename, role, fact }: FactColumnProps) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-background/70 p-2.5 text-xs">
      <p className="text-[11px] font-medium text-muted-foreground">
        {side} · {filename}
        {role !== null ? ` · ${role}` : ""}
      </p>
      {fact === undefined ? (
        <p className="italic text-muted-foreground">Not present in this record.</p>
      ) : (
        <>
          <p className="text-sm font-medium break-words">{fact.raw_value}</p>
          {fact.normalized_value !== null && fact.normalized_value !== fact.raw_value ? (
            <p className="text-muted-foreground">
              Normalized: <span className="font-mono">{fact.normalized_value}</span>
            </p>
          ) : null}
          {fact.source_quote !== null ? (
            <blockquote className="border-l-2 pl-2 text-muted-foreground">
              “{fact.source_quote}”
              {fact.source_page !== null ? ` — p. ${fact.source_page}` : ""}
            </blockquote>
          ) : null}
          {fact.source_locator_status === "approximate" ? (
            <p className="text-[11px] text-muted-foreground">
              Image transcription — approximate locator
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

export interface AttributeComparisonProps {
  readonly candidate: CandidateWithEvidence;
}

export function AttributeComparison({ candidate }: AttributeComparisonProps) {
  const factsA = new Map(candidate.mentionA.facts.map((fact) => [fact.id, fact] as const));
  const factsB = new Map(candidate.mentionB.facts.map((fact) => [fact.id, fact] as const));
  const rows = [...candidate.evidence].sort(
    (left, right) => groupRank(left.attributeType) - groupRank(right.attributeType),
  );

  return (
    <section aria-label="Attribute comparison" className="flex flex-col gap-3">
      {rows.map((row) => {
        const factA = row.factAId !== null ? factsA.get(row.factAId) : undefined;
        const factB = row.factBId !== null ? factsB.get(row.factBId) : undefined;
        const reason = evidenceReason(row.details);
        const isConflict = row.comparisonStatus === "conflict";

        return (
          <div
            key={row.id}
            className={cn(
              "rounded-2xl border p-3",
              isConflict &&
                "border-red-300 bg-red-50/50 dark:border-red-500/40 dark:bg-red-950/20",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-semibold">
                  {getAttributeGroupLabel(row.attributeType)}
                </h4>
                <ComparisonStateBadge state={row.comparisonStatus} />
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">
                {formatComparisonMethod(row.comparisonMethod)}
              </span>
            </div>

            {reason !== null ? (
              <p className="mt-1 text-xs text-muted-foreground">{reason}</p>
            ) : null}

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <FactColumn
                side="A"
                filename={candidate.mentionA.documentFilename}
                role={candidate.mentionA.roleInDocument}
                fact={factA}
              />
              <FactColumn
                side="B"
                filename={candidate.mentionB.documentFilename}
                role={candidate.mentionB.roleInDocument}
                fact={factB}
              />
            </div>
          </div>
        );
      })}
    </section>
  );
}
