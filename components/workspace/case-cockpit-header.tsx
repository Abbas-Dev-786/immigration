import type { ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import { CaseStatusBadge } from "@/components/workspace/state-badge"
import { formatDateTime } from "@/lib/format"
import type { CaseRow, ProcessingRunRow } from "@/lib/types"

export interface CaseCockpitHeaderProps {
  readonly caseRow: CaseRow
  readonly documentCount: number
  readonly candidateCount: number
  readonly conflictCount: number
  readonly latestRun: ProcessingRunRow | null
  readonly children?: ReactNode
}

function CountChip({ children }: { readonly children: ReactNode }) {
  return (
    <Badge variant="outline" className="tabular-nums">
      {children}
    </Badge>
  )
}

export function CaseCockpitHeader({
  caseRow,
  documentCount,
  candidateCount,
  conflictCount,
  latestRun,
  children,
}: CaseCockpitHeaderProps) {
  return (
    <section
      aria-labelledby="case-cockpit-title"
      className="rounded-4xl bg-card p-4 text-card-foreground shadow-md ring-1 ring-foreground/5 sm:p-5 dark:ring-foreground/10"
    >
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <h1
            id="case-cockpit-title"
            className="truncate text-2xl font-semibold tracking-tight"
          >
            {caseRow.title}
          </h1>

          {caseRow.description !== null ? (
            <p className="mt-1 max-w-2xl text-sm break-words text-muted-foreground">
              {caseRow.description}
            </p>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <CaseStatusBadge status={caseRow.status} />
            {caseRow.is_synthetic ? (
              <Badge variant="outline">Synthetic case</Badge>
            ) : null}
            <span className="text-xs text-muted-foreground">
              Created {formatDateTime(caseRow.created_at)}
            </span>
          </div>
        </div>

        {children !== undefined ? (
          <div className="flex flex-wrap items-center gap-2 xl:justify-end">
            {children}
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
        <CountChip>{documentCount} documents</CountChip>
        <CountChip>{candidateCount} candidates</CountChip>
        <CountChip>{conflictCount} conflicts</CountChip>
        <Badge variant="outline" className="ml-auto">
          {latestRun === null
            ? "No analysis run yet"
            : `Last run: ${latestRun.status}`}
        </Badge>
      </div>
    </section>
  )
}
