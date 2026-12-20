"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  DownloadIcon,
  Loader2Icon,
  RotateCcwIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  XCircleIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useToastManager } from "@/components/ui/toast"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import type {
  QaFindingResponse,
  QaFindingRow,
  QaFindingStatus,
  QaRunResponse,
  QaSeverity,
} from "@/lib/types"
import { cn } from "@/lib/utils"

const SEVERITY_LABELS: Readonly<Record<QaSeverity, string>> = {
  critical: "Critical",
  warning: "Warning",
  info: "Info",
}

const SEVERITY_CLASSES: Readonly<Record<QaSeverity, string>> = {
  critical:
    "border-destructive/30 bg-destructive/10 text-destructive dark:border-destructive/50",
  warning:
    "border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100",
  info: "border-border bg-muted text-muted-foreground",
}

const STATUS_LABELS: Readonly<Record<QaFindingStatus, string>> = {
  open: "Open",
  resolved: "Resolved",
  dismissed: "Dismissed",
}

const SEVERITY_ORDER: Readonly<Record<QaSeverity, number>> = {
  critical: 3,
  warning: 2,
  info: 1,
}

export interface QaPanelProps {
  readonly caseId: string
  readonly findings: readonly QaFindingRow[]
  readonly documents: readonly {
    readonly id: string
    readonly filename: string
  }[]
  readonly checklistItems: readonly {
    readonly id: string
    readonly title: string
  }[]
}

export function QaPanel({
  caseId,
  findings,
  documents,
  checklistItems,
}: QaPanelProps) {
  const router = useRouter()
  const toastManager = useToastManager()
  const [isRunning, setIsRunning] = useState(false)
  const [busyFindingId, setBusyFindingId] = useState<string | null>(null)
  const documentById = useMemo(
    () =>
      new Map(documents.map((document) => [document.id, document] as const)),
    [documents]
  )
  const itemById = useMemo(
    () => new Map(checklistItems.map((item) => [item.id, item] as const)),
    [checklistItems]
  )
  const sortedFindings = useMemo(
    () =>
      [...findings].sort(
        (a, b) =>
          (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1) ||
          SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity] ||
          a.title.localeCompare(b.title)
      ),
    [findings]
  )
  const openCount = findings.filter(
    (finding) => finding.status === "open"
  ).length
  const criticalOpen = findings.filter(
    (finding) => finding.status === "open" && finding.severity === "critical"
  ).length

  async function handleRunQa() {
    if (isRunning) return
    setIsRunning(true)
    try {
      const summary = await apiRequest<QaRunResponse>(
        `/api/cases/${caseId}/qa`,
        {
          method: "POST",
        }
      )
      toastManager.add({
        title: `QA checks complete: ${summary.findings} finding${summary.findings === 1 ? "" : "s"}`,
        description: `${summary.critical} critical, ${summary.warning} warning, ${summary.info} info. Deterministic results are ready for review.`,
        type: summary.critical > 0 ? "warning" : "success",
      })
      router.refresh()
    } catch (error) {
      toastManager.add({
        title: "Could not run QA checks",
        description:
          error instanceof ApiClientError
            ? error.message
            : "Try again in a moment.",
        type: "error",
      })
    } finally {
      setIsRunning(false)
    }
  }

  async function handleAction(
    findingId: string,
    action: "resolve" | "dismiss" | "reopen"
  ) {
    if (busyFindingId !== null) return
    setBusyFindingId(findingId)
    try {
      await apiRequest<QaFindingResponse>(
        `/api/cases/${caseId}/qa/${findingId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      )
      toastManager.add({
        title:
          action === "resolve"
            ? "Finding marked resolved"
            : action === "dismiss"
              ? "Finding dismissed"
              : "Finding reopened",
        type: "success",
      })
      router.refresh()
    } catch (error) {
      toastManager.add({
        title: "Could not update QA finding",
        description:
          error instanceof ApiClientError
            ? error.message
            : "Try again in a moment.",
        type: "error",
      })
    } finally {
      setBusyFindingId(null)
    }
  }

  return (
    <Card size="sm" aria-label="Packet QA">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheckIcon className="size-4 text-primary" aria-hidden="true" />
          Packet QA
        </CardTitle>
        <CardDescription>
          Deterministic checks for missing items and inconsistencies across
          uploaded documents. Findings are review prompts for the consultant,
          not legal conclusions.
        </CardDescription>
        <CardAction>
          <span className="text-xs text-muted-foreground">
            {openCount} open · {criticalOpen} critical
          </span>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-muted/30 p-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Deterministic QA checks</p>
            <p className="text-xs text-muted-foreground">
              Checks missing required items, conflicting extracted facts, expiry
              dates, stale financial dates, signature status, and obvious
              document-type mismatches.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/cases/${caseId}/qa-report?format=md`}
              download
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              <DownloadIcon aria-hidden="true" />
              Download QA report
            </a>
            <Button
              type="button"
              size="sm"
              disabled={isRunning}
              aria-busy={isRunning}
              onClick={() => void handleRunQa()}
            >
              {isRunning ? (
                <Loader2Icon className="animate-spin" aria-hidden="true" />
              ) : (
                <ShieldAlertIcon aria-hidden="true" />
              )}
              {isRunning ? "Running QA checks…" : "Run QA checks"}
            </Button>
          </div>
        </div>

        {sortedFindings.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-4 text-center text-xs text-muted-foreground">
            No QA findings yet. Run QA after documents have been extracted.
          </p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="QA findings">
            {sortedFindings.map((finding) => {
              const isBusy = busyFindingId === finding.id
              const document =
                finding.document_id === null
                  ? undefined
                  : documentById.get(finding.document_id)
              const checklistItem =
                finding.checklist_item_id === null
                  ? undefined
                  : itemById.get(finding.checklist_item_id)
              return (
                <li key={finding.id} className="rounded-2xl border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className={SEVERITY_CLASSES[finding.severity]}
                        >
                          {finding.severity === "critical" ? (
                            <AlertTriangleIcon aria-hidden="true" />
                          ) : (
                            <ShieldAlertIcon aria-hidden="true" />
                          )}
                          {SEVERITY_LABELS[finding.severity]}
                        </Badge>
                        <Badge variant="outline">
                          {STATUS_LABELS[finding.status]}
                        </Badge>
                        <p className="font-medium">{finding.title}</p>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {finding.description}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {document !== undefined
                          ? `Source: ${document.filename}`
                          : "Checklist item"}
                        {checklistItem !== undefined
                          ? ` · ${checklistItem.title}`
                          : ""}
                      </p>
                      <p className="mt-1 rounded-lg bg-muted/50 px-2 py-1 font-mono text-[11px] break-all text-muted-foreground">
                        {JSON.stringify(finding.evidence)}
                      </p>
                      {finding.consultant_note !== null ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Consultant note: {finding.consultant_note}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {finding.status === "open" ? (
                        <>
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={isBusy}
                            aria-label={`Resolve ${finding.title}`}
                            onClick={() =>
                              void handleAction(finding.id, "resolve")
                            }
                          >
                            {isBusy ? (
                              <Loader2Icon
                                className="animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <CheckCircle2Icon aria-hidden="true" />
                            )}
                            Resolve
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            disabled={isBusy}
                            aria-label={`Dismiss ${finding.title}`}
                            onClick={() =>
                              void handleAction(finding.id, "dismiss")
                            }
                          >
                            <XCircleIcon aria-hidden="true" />
                            Dismiss
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          disabled={isBusy}
                          aria-label={`Reopen ${finding.title}`}
                          onClick={() =>
                            void handleAction(finding.id, "reopen")
                          }
                        >
                          {isBusy ? (
                            <Loader2Icon
                              className="animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <RotateCcwIcon aria-hidden="true" />
                          )}
                          Reopen
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <p className="text-xs text-muted-foreground">
          QA findings are a consultant review aid. They are not legal advice, an
          eligibility decision, or a prediction of approval.
        </p>
      </CardContent>
    </Card>
  )
}
