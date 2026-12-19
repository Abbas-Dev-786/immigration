"use client"

/**
 * Collapsible Evidence Tray: the deterministic facts behind the selected
 * candidate, available beside the evidence canvas without leaving the graph.
 * Every value is read directly from the extracted facts. Nothing here is
 * AI-generated and nothing here mutates candidate data.
 */

import { useId } from "react"
import { ChevronDownIcon, FileSearchIcon, InfoIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { ComparisonStateBadge } from "@/components/workspace/state-badge"
import {
  formatComparisonMethod,
  getAttributeGroupLabel,
  shortDocumentLabel,
} from "@/lib/labels"
import type {
  AttributeFactRow,
  CandidateEvidenceItem,
  CandidateWithEvidence,
} from "@/lib/types"
import { cn } from "@/lib/utils"

export interface EvidenceTrayProps {
  readonly candidate: CandidateWithEvidence | null
  readonly isOpen: boolean
  readonly onOpenChange: (open: boolean) => void
}

const GROUP_ORDER = [
  "name",
  "dob",
  "document_id",
  "place",
  "relationship",
] as const

function groupRank(attributeType: string): number {
  const index = GROUP_ORDER.indexOf(
    attributeType as (typeof GROUP_ORDER)[number]
  )
  return index === -1 ? GROUP_ORDER.length : index
}

function evidenceReason(
  details: CandidateEvidenceItem["details"]
): string | null {
  if (typeof details !== "object" || details === null || Array.isArray(details)) {
    return null
  }
  const reason = (details as { reason?: unknown }).reason
  return typeof reason === "string" ? reason : null
}

interface FactEvidenceCardProps {
  readonly side: "A" | "B"
  readonly filename: string
  readonly role: string | null
  readonly fact: AttributeFactRow | undefined
}

function FactEvidenceCard({
  side,
  filename,
  role,
  fact,
}: FactEvidenceCardProps) {
  const locator = `${side} · ${filename}${role !== null ? ` · ${role}` : ""}`

  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-2xl bg-background/70 p-2.5 text-xs ring-1 ring-foreground/5 dark:ring-foreground/10">
      <p className="text-[11px] font-medium [overflow-wrap:anywhere] break-words text-muted-foreground">
        {locator}
      </p>
      {fact === undefined ? (
        <p className="text-xs italic text-muted-foreground">
          Not present in this record.
        </p>
      ) : (
        <dl className="grid min-w-0 max-w-full grid-cols-1 gap-1.5">
          <div className="min-w-0">
            <dt className="text-[11px] text-muted-foreground">Raw value</dt>
            <dd className="font-medium [overflow-wrap:anywhere] break-words text-foreground">
              {fact.raw_value}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-muted-foreground">
              Normalized value
            </dt>
            <dd className="font-mono [overflow-wrap:anywhere] break-words text-foreground">
              {fact.normalized_value ?? "Not recorded"}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-muted-foreground">Source quote</dt>
            <dd className="[overflow-wrap:anywhere] break-words text-muted-foreground">
              {fact.source_quote !== null
                ? `“${fact.source_quote}”`
                : "No source quote recorded"}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-muted-foreground">Page</dt>
            <dd className="text-foreground tabular-nums">
              {fact.source_page !== null
                ? `p. ${fact.source_page}`
                : "No page recorded"}
            </dd>
          </div>
        </dl>
      )}
      {fact?.source_locator_status === "approximate" ? (
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Image transcription — approximate locator
        </p>
      ) : null}
    </div>
  )
}

export function EvidenceTray({
  candidate,
  isOpen,
  onOpenChange,
}: EvidenceTrayProps) {
  const titleId = useId()

  if (candidate === null) {
    return null
  }

  const factsA = new Map(
    candidate.mentionA.facts.map((fact) => [fact.id, fact] as const)
  )
  const factsB = new Map(
    candidate.mentionB.facts.map((fact) => [fact.id, fact] as const)
  )
  const rows = [...candidate.evidence].sort(
    (left, right) =>
      groupRank(left.attributeType) - groupRank(right.attributeType)
  )

  const pairTitle = `${shortDocumentLabel(
    candidate.mentionA.documentFilename
  )} ↔ ${shortDocumentLabel(candidate.mentionB.documentFilename)}`
  const namePair = `${
    candidate.mentionA.displayName ?? "Unnamed mention"
  } ↔ ${candidate.mentionB.displayName ?? "Unnamed mention"}`
  const attributeSummary =
    rows.length > 0
      ? Array.from(
          new Set(rows.map((row) => getAttributeGroupLabel(row.attributeType)))
        ).join(" · ")
      : "No attribute comparisons recorded"

  return (
    <section
      aria-labelledby={titleId}
      className="w-full min-w-0 max-w-full rounded-4xl bg-card text-card-foreground shadow-md ring-1 ring-foreground/5 dark:ring-foreground/10"
    >
      <Collapsible
        open={isOpen}
        onOpenChange={onOpenChange}
        className="min-w-0"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 p-3 sm:p-4">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl border bg-muted/50">
              <FileSearchIcon
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id={titleId}
                  className="text-sm font-semibold tracking-tight"
                >
                  Evidence tray
                </h3>
                <Badge variant="outline">Deterministic evidence</Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed [overflow-wrap:anywhere] text-muted-foreground">
                <span className="font-medium text-foreground">
                  {pairTitle}
                </span>
                {" · "}
                <span>{namePair}</span>
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed [overflow-wrap:anywhere] text-muted-foreground">
                {attributeSummary}
              </p>
            </div>
          </div>

          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
              />
            }
          >
            {isOpen ? "Collapse" : "Expand"}
            <ChevronDownIcon
              className={cn(
                "transition-transform",
                isOpen && "rotate-180"
              )}
              aria-hidden="true"
            />
          </CollapsibleTrigger>
        </div>

        <CollapsibleContent className="min-w-0">
          <div className="border-t p-3 sm:p-4">
            {rows.length > 0 ? (
              <ol className="flex flex-col gap-3">
                {rows.map((row) => {
                  const factA =
                    row.factAId !== null ? factsA.get(row.factAId) : undefined
                  const factB =
                    row.factBId !== null ? factsB.get(row.factBId) : undefined
                  const reason = evidenceReason(row.details)
                  const isConflict = row.comparisonStatus === "conflict"

                  return (
                    <li
                      key={row.id}
                      className={cn(
                        "min-w-0 rounded-3xl border p-3",
                        isConflict &&
                          "border-red-300 bg-red-50/50 dark:border-red-500/40 dark:bg-red-950/20"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <h4 className="text-sm font-semibold break-words">
                            {getAttributeGroupLabel(row.attributeType)}
                          </h4>
                          <ComparisonStateBadge
                            state={row.comparisonStatus}
                          />
                        </div>
                        <span className="min-w-0 font-mono text-[11px] [overflow-wrap:anywhere] text-muted-foreground">
                          {`Method: ${formatComparisonMethod(
                            row.comparisonMethod
                          )}`}
                        </span>
                      </div>

                      {reason !== null ? (
                        <p className="mt-1 text-xs leading-relaxed [overflow-wrap:anywhere] break-words text-muted-foreground">
                          {reason}
                        </p>
                      ) : null}

                      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                        <FactEvidenceCard
                          side="A"
                          filename={candidate.mentionA.documentFilename}
                          role={candidate.mentionA.roleInDocument}
                          fact={factA}
                        />
                        <FactEvidenceCard
                          side="B"
                          filename={candidate.mentionB.documentFilename}
                          role={candidate.mentionB.roleInDocument}
                          fact={factB}
                        />
                      </div>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <p className="rounded-2xl border border-dashed p-3 text-xs leading-relaxed text-muted-foreground">
                No attribute comparisons were recorded for this provisional
                link.
              </p>
            )}

            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
              <InfoIcon
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                Deterministic evidence — read directly from extracted facts.
                Not AI-generated and not an identity determination.
              </span>
            </p>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </section>
  )
}
