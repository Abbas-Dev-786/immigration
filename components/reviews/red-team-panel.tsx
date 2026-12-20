"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  Loader2Icon,
  ScaleIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
import { formatDateTime } from "@/lib/format"
import type {
  ChecklistItemRow,
  QaFindingRow,
  RedTeamReviewResponse,
  RedTeamReviewRow,
  RedTeamReviewStatus,
} from "@/lib/types"

const STATUS_LABELS: Readonly<Record<RedTeamReviewStatus, string>> = {
  valid: "Review ready",
  rejected: "Citations rejected",
  not_generated: "Not generated",
}

function statusClass(status: RedTeamReviewStatus): string {
  if (status === "valid") {
    return "border-emerald-300/70 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
  }
  if (status === "rejected") {
    return "border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
  }
  return "border-border bg-muted text-muted-foreground"
}

function CitationList({
  ids,
  labelById,
}: {
  readonly ids: readonly string[]
  readonly labelById: ReadonlyMap<string, string>
}) {
  if (ids.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No matching sources for this side.
      </p>
    )
  }
  return (
    <div>
      <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        Cited sources · {ids.length}
      </p>
      <ul className="mt-1.5 flex min-w-0 flex-wrap gap-1.5" aria-label="Red Team citations">
        {ids.map((id) => (
          <li key={id} className="max-w-full">
            <Badge
              variant="outline"
              title={id}
              className="h-auto max-w-full justify-start py-1 text-left leading-snug break-words whitespace-normal"
            >
              {labelById.get(id) ?? id}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  )
}

export interface RedTeamPanelProps {
  readonly caseId: string
  readonly reviews: readonly RedTeamReviewRow[]
  readonly checklistItems: readonly ChecklistItemRow[]
  readonly qaFindings: readonly QaFindingRow[]
}

export function RedTeamPanel({
  caseId,
  reviews,
  checklistItems,
  qaFindings,
}: RedTeamPanelProps) {
  const router = useRouter()
  const toastManager = useToastManager()
  const [latest, setLatest] = useState<RedTeamReviewRow | null>(null)
  const [isRunning, setIsRunning] = useState(false)

  const labelById = useMemo(() => {
    const labels = new Map<string, string>()
    for (const item of checklistItems) {
      labels.set(`checklist:${item.id}`, `Checklist — ${item.title}`)
    }
    for (const finding of qaFindings) {
      labels.set(`qa:${finding.id}`, `QA — ${finding.title}`)
    }
    return labels
  }, [checklistItems, qaFindings])

  const allReviews =
    latest === null
      ? reviews
      : [latest, ...reviews.filter((review) => review.id !== latest.id)]
  const latestReview = allReviews[0] ?? null
  const history = allReviews.slice(1)

  async function handleRun() {
    if (isRunning) return
    setIsRunning(true)
    try {
      const response = await apiRequest<RedTeamReviewResponse>(
        `/api/cases/${caseId}/red-team`,
        { method: "POST" }
      )
      setLatest(response.review)
      toastManager.add({
        title:
          response.review.status === "valid"
            ? "Red Team review ready"
            : response.review.status === "rejected"
              ? "Red Team citations were rejected"
              : "Red Team review was not generated",
        description:
          response.review.status === "valid"
            ? "Immutable review snapshot saved for consultant consideration."
            : "Deterministic checklist and QA findings are unchanged.",
        type: response.review.status === "valid" ? "success" : "warning",
      })
      router.refresh()
    } catch (error) {
      toastManager.add({
        title: "Could not run Red Team review",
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

  return (
    <Card size="sm" aria-label="Pre-submission Red Team">
      <CardHeader>
        <CardTitle
          role="heading"
          aria-level={2}
          className="flex items-center gap-2 text-base"
        >
          <ScaleIcon className="size-4 text-primary" aria-hidden="true" />
          Pre-submission Red Team
        </CardTitle>
        <CardDescription>
          Two grounded reviewers examine packet completeness: the Advocate
          summarizes documented support, while the Challenger surfaces items to
          verify. Outputs are citation-validated immutable snapshots and never
          decide eligibility or approval.
        </CardDescription>
        <CardAction>
          <Badge variant="outline">Non-legal review</Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-muted/30 p-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Challenge the packet</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              The Advocate cites approved or received checklist items and closed
              QA findings. The Challenger cites missing or needs-review items
              and open QA findings.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={isRunning}
            aria-busy={isRunning}
            onClick={() => void handleRun()}
          >
            {isRunning ? (
              <Loader2Icon className="animate-spin" aria-hidden="true" />
            ) : (
              <ScaleIcon aria-hidden="true" />
            )}
            {isRunning ? "Challenging packet…" : "Run Red Team review"}
          </Button>
        </div>

        {latestReview === null ? (
          <p className="rounded-2xl border border-dashed p-4 text-center text-xs text-muted-foreground">
            No Red Team review yet. Run one after checklist items or QA findings
            exist to generate a citation-checked Advocate/Challenger snapshot.
          </p>
        ) : (
          <div className="rounded-2xl border bg-muted/20 p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={statusClass(latestReview.status)}
              >
                {STATUS_LABELS[latestReview.status]}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {formatDateTime(latestReview.generated_at)}
              </span>
            </div>

            {latestReview.status === "valid" ? (
              <div className="mt-3 grid items-start gap-3 md:grid-cols-2">
                <section
                  aria-label="Advocate review"
                  className="min-w-0 rounded-2xl border border-emerald-300/70 bg-emerald-50/60 p-3 dark:border-emerald-500/30 dark:bg-emerald-950/20"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <CheckCircle2Icon
                      className="size-4 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <h3 className="text-sm font-semibold">Advocate</h3>
                    <Badge variant="outline">Documented support</Badge>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed break-words whitespace-pre-wrap">
                    {latestReview.advocate_summary}
                  </p>
                  <div className="mt-3">
                    <CitationList
                      ids={latestReview.advocate_citation_ids}
                      labelById={labelById}
                    />
                  </div>
                </section>

                <section
                  aria-label="Challenger review"
                  className="min-w-0 rounded-2xl border border-amber-300/70 bg-amber-50/60 p-3 dark:border-amber-500/30 dark:bg-amber-950/20"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangleIcon
                      className="size-4 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    <h3 className="text-sm font-semibold">Challenger</h3>
                    <Badge variant="outline">Items to verify</Badge>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed break-words whitespace-pre-wrap">
                    {latestReview.challenger_summary}
                  </p>
                  <div className="mt-3">
                    <CitationList
                      ids={latestReview.challenger_citation_ids}
                      labelById={labelById}
                    />
                  </div>
                </section>
              </div>
            ) : (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100">
                <ShieldAlertIcon
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {latestReview.status === "rejected"
                    ? "The generated arguments cited unsupported packet sources and were rejected. No AI arguments are displayed; deterministic checklist and QA findings remain authoritative."
                    : "The Red Team review could not be generated right now. Deterministic checklist and QA findings remain available."}
                  {latestReview.reason !== null ? (
                    <span className="mt-1 block font-mono text-[11px]">
                      Reason: {latestReview.reason}
                    </span>
                  ) : null}
                </span>
              </div>
            )}
          </div>
        )}

        {history.length > 0 ? (
          <details className="group rounded-2xl border bg-background/50">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <ShieldCheckIcon
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                Earlier Red Team snapshots ({history.length})
              </span>
              <ChevronDownIcon
                className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <ol className="divide-y border-t" aria-label="Earlier Red Team snapshots">
              {history.map((review) => (
                <li key={review.id} className="flex flex-col gap-2 px-3 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant="outline"
                      className={statusClass(review.status)}
                    >
                      {STATUS_LABELS[review.status]}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(review.generated_at)}
                    </span>
                  </div>
                  {review.status === "valid" ? (
                    <div className="grid gap-2 text-xs md:grid-cols-2">
                      <p className="leading-relaxed">
                        <span className="font-medium">Advocate:</span>{" "}
                        {review.advocate_summary}
                      </p>
                      <p className="leading-relaxed">
                        <span className="font-medium">Challenger:</span>{" "}
                        {review.challenger_summary}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No AI arguments displayed.
                      {review.reason !== null ? ` (${review.reason})` : ""}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </details>
        ) : null}

        <p className="text-xs leading-relaxed text-muted-foreground">
          AI-generated review support only. The consultant remains the
          decision-maker. This is not legal advice, an eligibility decision, an
          approval prediction, or coaching to change or withhold facts.
        </p>
      </CardContent>
    </Card>
  )
}
