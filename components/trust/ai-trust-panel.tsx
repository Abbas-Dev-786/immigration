"use client"

import {
  ActivityIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ClipboardListIcon,
  CoinsIcon,
  CpuIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TimerIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { formatDateTime } from "@/lib/format"
import type { AiTelemetry } from "@/lib/telemetry/types"

function shortModelName(modelId: string): string {
  return modelId.split("/").pop() ?? modelId
}

function formatDuration(ms: number | null): string {
  if (ms === null) return "—"
  if (ms < 1000) return `${String(ms)} ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`
  const minutes = Math.floor(ms / 60_000)
  const seconds = Math.round((ms % 60_000) / 1000)
  return `${String(minutes)}m ${String(seconds)}s`
}

const INTAKE_STATUS_LABELS: Readonly<Record<AiTelemetry["intake"]["status"], string>> = {
  not_started: "Not started",
  not_generated: "Brief not generated",
  valid: "Valid, citation-checked brief",
  rejected: "Brief citations rejected",
}

function intakeStatusClass(status: AiTelemetry["intake"]["status"]): string {
  if (status === "valid") {
    return "border-emerald-300/70 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
  }
  if (status === "rejected" || status === "not_generated") {
    return "border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
  }
  return "border-border bg-muted text-muted-foreground"
}

function Metric({
  icon,
  label,
  value,
  detail,
  title,
}: {
  readonly icon: React.ReactNode
  readonly label: string
  readonly value: string
  readonly detail: string
  readonly title?: string
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-2xl border bg-muted/20 p-3">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className="text-lg font-semibold tracking-tight break-words" title={title}>
        {value}
      </p>
      <p className="text-xs leading-relaxed text-muted-foreground break-words">
        {detail}
      </p>
    </div>
  )
}

export interface AiTrustPanelProps {
  readonly telemetry: AiTelemetry
}

export function AiTrustPanel({ telemetry }: AiTrustPanelProps) {
  const activeGuardrails = telemetry.guardrails.filter(
    (guardrail) => guardrail.status === "active"
  ).length
  const reviewedFindings = telemetry.qa.resolved + telemetry.qa.dismissed
  const qaResolutionPercent =
    telemetry.qa.total === 0
      ? 0
      : Math.round((reviewedFindings / telemetry.qa.total) * 100)
  const latestRun = telemetry.latestRun
  const modelShort = shortModelName(telemetry.configuredModelId)

  return (
    <Card size="sm" aria-label="AI trust and telemetry">
      <CardHeader>
        <CardTitle
          role="heading"
          aria-level={2}
          className="flex items-center gap-2 text-base"
        >
          <ShieldCheckIcon
            className="size-4 text-primary"
            aria-hidden="true"
          />
          AI trust &amp; telemetry
        </CardTitle>
        <CardDescription>
          Inspect which pinned model ran, how long it took, token and retry
          overhead, QA resolution, and whether the review guardrails held.
          Telemetry is not an approval score.
        </CardDescription>
        <CardAction>
          <Badge variant="outline">
            <CheckCircle2Icon aria-hidden="true" />
            Human-in-the-loop
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            icon={<CpuIcon className="size-3.5" aria-hidden="true" />}
            label="Pinned model"
            value={modelShort}
            title={telemetry.configuredModelId}
            detail={
              telemetry.observedModelIds.length === 0
                ? "No stored AI runs or artifacts yet"
                : `${String(telemetry.observedModelIds.length)} observed model${telemetry.observedModelIds.length === 1 ? "" : "s"} across stored records`
            }
          />
          <Metric
            icon={<ActivityIcon className="size-3.5" aria-hidden="true" />}
            label="Latest run"
            value={latestRun === null ? "No runs yet" : latestRun.status}
            detail={
              latestRun === null
                ? "Run analysis to populate execution telemetry"
                : `${formatDuration(latestRun.durationMs)} · ${latestRun.mode} · concurrency ${String(latestRun.concurrencyLimit)}`
            }
          />
          <Metric
            icon={<CoinsIcon className="size-3.5" aria-hidden="true" />}
            label="Token usage"
            value={
              telemetry.tokens === null
                ? "—"
                : telemetry.tokens.totalTokens.toLocaleString()
            }
            detail={
              telemetry.tokens === null
                ? "No usage metadata recorded by the provider"
                : `${telemetry.tokens.promptTokens.toLocaleString()} prompt · ${telemetry.tokens.completionTokens.toLocaleString()} completion`
            }
          />
          <Metric
            icon={<RotateCcwIcon className="size-3.5" aria-hidden="true" />}
            label="Attempts & retries"
            value={`${String(telemetry.totalAttempts)} attempt${telemetry.totalAttempts === 1 ? "" : "s"}`}
            detail={`${String(telemetry.retryCount)} retr${telemetry.retryCount === 1 ? "y" : "ies"} · avg ${formatDuration(telemetry.averageDurationMs)}`}
          />
        </div>

        <div className="rounded-2xl border p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Guardrails</h3>
              <p className="text-xs text-muted-foreground">
                Deterministic checks applied around every AI-assisted review
                action.
              </p>
            </div>
            <Badge variant="outline">
              {String(activeGuardrails)} of {String(telemetry.guardrails.length)}{" "}
              active
            </Badge>
          </div>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {telemetry.guardrails.map((guardrail) => {
              const isActive = guardrail.status === "active"
              return (
                <li key={guardrail.id} className="flex items-start gap-2.5">
                  {isActive ? (
                    <CheckCircle2Icon
                      className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertTriangleIcon
                      className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{guardrail.label}</p>
                    <p className="text-xs leading-relaxed break-words text-muted-foreground">
                      {guardrail.detail}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="grid gap-3 lg:grid-cols-3">
          <div className="flex flex-col gap-3 rounded-2xl border p-3 sm:p-4">
            <div className="flex items-center gap-2">
              <ShieldCheckIcon
                className="size-4 text-primary"
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold">QA resolution</h3>
            </div>
            <p className="text-lg font-semibold">
              {telemetry.qa.total === 0
                ? "No QA findings"
                : `${String(reviewedFindings)} of ${String(telemetry.qa.total)} reviewed`}
            </p>
            <Progress
              value={qaResolutionPercent}
              aria-label="QA finding resolution"
              aria-valuetext={`${String(reviewedFindings)} of ${String(telemetry.qa.total)} QA findings resolved or dismissed`}
            />
            <p className="text-xs text-muted-foreground">
              {String(telemetry.qa.open)} open ·{" "}
              {String(telemetry.qa.criticalOpen)} critical open ·{" "}
              {String(telemetry.qa.resolved)} resolved ·{" "}
              {String(telemetry.qa.dismissed)} dismissed
            </p>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border p-3 sm:p-4">
            <div className="flex items-center gap-2">
              <ClipboardListIcon
                className="size-4 text-primary"
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold">Intake brief status</h3>
            </div>
            <Badge
              variant="outline"
              className={`w-fit ${intakeStatusClass(telemetry.intake.status)}`}
            >
              {INTAKE_STATUS_LABELS[telemetry.intake.status]}
            </Badge>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {String(telemetry.intake.answerCount)} answer
              {telemetry.intake.answerCount === 1 ? "" : "s"} saved
              {telemetry.intake.status === "valid"
                ? ` · ${String(telemetry.intake.citedQuestionCount)} cited answer key${telemetry.intake.citedQuestionCount === 1 ? "" : "s"}`
                : ""}
            </p>
            {telemetry.intake.reason !== null ? (
              <p className="font-mono text-[11px] break-all text-muted-foreground">
                Reason: {telemetry.intake.reason}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border p-3 sm:p-4">
            <div className="flex items-center gap-2">
              <SparklesIcon
                className="size-4 text-primary"
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold">AI review artifacts</h3>
            </div>
            <dl className="grid gap-2 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted-foreground">Case questions</dt>
                <dd className="text-right font-medium">
                  {String(telemetry.artifacts.caseQuestions)} total ·{" "}
                  {String(telemetry.artifacts.caseQuestionsAnswered)} answered
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted-foreground">Follow-up rounds</dt>
                <dd className="text-right font-medium">
                  {String(telemetry.artifacts.followUpRounds)} total ·{" "}
                  {String(telemetry.artifacts.followUpRoundsValid)} valid
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted-foreground">Red Team reviews</dt>
                <dd className="text-right font-medium">
                  {String(telemetry.artifacts.redTeamReviews)} total ·{" "}
                  {String(telemetry.artifacts.redTeamReviewsValid)} valid
                </dd>
              </div>
            </dl>
            <p className="text-xs text-muted-foreground">
              {String(telemetry.activity.qaRuns)} QA run
              {telemetry.activity.qaRuns === 1 ? "" : "s"} ·{" "}
              {String(telemetry.activity.questionsAsked)} question
              {telemetry.activity.questionsAsked === 1 ? "" : "s"} asked in the
              audit log
            </p>
          </div>
        </div>

        {telemetry.runs.length > 0 ? (
          <details className="group rounded-2xl border bg-background/50">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <TimerIcon
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                Run history ({String(telemetry.runCounts.total)})
              </span>
              <ChevronDownIcon
                className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="overflow-x-auto border-t">
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <caption className="sr-only">
                  Stored AI processing runs for this case
                </caption>
                <thead className="bg-muted/40">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Started</th>
                    <th scope="col" className="px-3 py-2 font-medium">Model</th>
                    <th scope="col" className="px-3 py-2 font-medium">Status</th>
                    <th scope="col" className="px-3 py-2 font-medium">Mode</th>
                    <th scope="col" className="px-3 py-2 font-medium">Duration</th>
                    <th scope="col" className="px-3 py-2 font-medium">Attempts</th>
                    <th scope="col" className="px-3 py-2 font-medium">Tokens</th>
                  </tr>
                </thead>
                <tbody>
                  {telemetry.runs.map((run) => (
                    <tr key={run.id} className="border-t">
                      <td className="px-3 py-2 whitespace-nowrap">
                        {formatDateTime(run.startedAt ?? run.createdAt)}
                      </td>
                      <td
                        className="max-w-[180px] truncate px-3 py-2"
                        title={run.modelId}
                      >
                        {shortModelName(run.modelId)}
                      </td>
                      <td className="px-3 py-2">{run.status}</td>
                      <td className="px-3 py-2">
                        {run.mode} · {String(run.concurrencyLimit)}
                      </td>
                      <td className="px-3 py-2">
                        {formatDuration(run.durationMs)}
                      </td>
                      <td className="px-3 py-2">
                        {String(run.documentAttempts)}
                        {run.retryCount > 0
                          ? ` (${String(run.retryCount)} retries)`
                          : ""}
                      </td>
                      <td className="px-3 py-2">
                        {run.tokenTotal === null
                          ? "—"
                          : run.tokenTotal.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        ) : null}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Telemetry is computed from stored run metadata, case events, QA
          findings, and append-only AI artifacts. It records operational
          behavior only — not legal sufficiency or approval likelihood.
        </p>
      </CardContent>
    </Card>
  )
}
