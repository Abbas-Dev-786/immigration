"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  CopyIcon,
  HelpCircleIcon,
  Loader2Icon,
  SparklesIcon,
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
import {
  parseFollowUpQuestions,
  type FollowUpQuestion,
} from "@/lib/follow-ups/validation"
import { formatDateTime } from "@/lib/format"
import type {
  IntakeFollowUpResponse,
  IntakeFollowUpRoundRow,
  IntakeFollowUpRoundStatus,
} from "@/lib/types"

const STATUS_LABELS: Readonly<Record<IntakeFollowUpRoundStatus, string>> = {
  valid: "Follow-ups ready",
  rejected: "Citations rejected",
  not_generated: "Not generated",
}

function statusClass(status: IntakeFollowUpRoundStatus): string {
  if (status === "valid") {
    return "border-emerald-300/70 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
  }
  if (status === "rejected") {
    return "border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
  }
  return "border-border bg-muted text-muted-foreground"
}

function FollowUpList({
  followUps,
  compact = false,
}: {
  readonly followUps: readonly FollowUpQuestion[]
  readonly compact?: boolean
}) {
  if (followUps.length === 0) return null
  return (
    <ol className={compact ? "flex flex-col gap-2" : "flex flex-col gap-3"}>
      {followUps.map((followUp, index) => (
        <li
          key={`${followUp.question}-${String(index)}`}
          className="rounded-2xl border bg-background/70 p-3"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
              {String(index + 1)}
            </span>
            <div className="min-w-0">
              <p className="text-sm leading-snug font-medium break-words">
                {followUp.question}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {followUp.reason}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {followUp.questionKeys.map((key) => (
                  <Badge key={key} variant="outline" className="font-mono text-[10px]">
                    {key}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

export interface AdaptiveFollowUpPanelProps {
  readonly caseId: string
  readonly rounds: readonly IntakeFollowUpRoundRow[]
  readonly hasAnswers: boolean
}

export function AdaptiveFollowUpPanel({
  caseId,
  rounds,
  hasAnswers,
}: AdaptiveFollowUpPanelProps) {
  const router = useRouter()
  const toastManager = useToastManager()
  const [latest, setLatest] = useState<IntakeFollowUpRoundRow | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [copiedRoundId, setCopiedRoundId] = useState<string | null>(null)

  const allRounds =
    latest === null
      ? rounds
      : [latest, ...rounds.filter((round) => round.id !== latest.id)]
  const latestRound = allRounds[0] ?? null
  const history = allRounds.slice(1)
  const latestFollowUps =
    latestRound === null ? [] : parseFollowUpQuestions(latestRound.follow_ups)

  async function handleGenerate() {
    if (isGenerating || !hasAnswers) return
    setIsGenerating(true)
    try {
      const response = await apiRequest<IntakeFollowUpResponse>(
        `/api/cases/${caseId}/intake/follow-ups`,
        { method: "POST" }
      )
      setLatest(response.round)
      const count = parseFollowUpQuestions(response.round.follow_ups).length
      if (response.round.status === "valid") {
        toastManager.add({
          title:
            count === 0
              ? "No follow-ups needed right now"
              : `${String(count)} follow-up question${count === 1 ? "" : "s"} ready`,
          description:
            "Stored separately for consultant review. Nothing was sent to the client.",
          type: "success",
        })
      } else {
        toastManager.add({
          title:
            response.round.status === "rejected"
              ? "Follow-up citations were rejected"
              : "Follow-ups were not generated",
          description: "Your intake answers are unchanged.",
          type: "warning",
        })
      }
      router.refresh()
    } catch (error) {
      toastManager.add({
        title: "Could not generate follow-ups",
        description:
          error instanceof ApiClientError
            ? error.message
            : "Try again in a moment.",
        type: "error",
      })
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleCopy(round: IntakeFollowUpRoundRow) {
    const followUps = parseFollowUpQuestions(round.follow_ups)
    if (followUps.length === 0) return
    const text = followUps
      .map((followUp, index) => `${String(index + 1)}. ${followUp.question}`)
      .join("\n")
    try {
      await navigator.clipboard.writeText(text)
      setCopiedRoundId(round.id)
      toastManager.add({
        title: "Follow-up questions copied",
        type: "success",
      })
    } catch {
      toastManager.add({
        title: "Copy failed",
        description: "Select the questions and copy them manually.",
        type: "error",
      })
    }
  }

  return (
    <Card size="sm" aria-label="Adaptive follow-up interview">
      <CardHeader>
        <CardTitle
          role="heading"
          aria-level={2}
          className="flex items-center gap-2 text-base"
        >
          <SparklesIcon className="size-4 text-primary" aria-hidden="true" />
          Adaptive follow-up interview
        </CardTitle>
        <CardDescription>
          Generates up to three neutral, factual follow-up questions for vague
          or incomplete answers in the latest client intake. Rounds are stored
          separately and never sent to the client automatically.
        </CardDescription>
        <CardAction>
          <Badge variant="outline">Up to 3 questions</Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-muted/30 p-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Clarify vague answers</p>
            <p className="text-xs text-muted-foreground">
              {hasAnswers
                ? "Uses only the saved intake answers and cites the question keys it is clarifying."
                : "Save at least one client answer in the intake interview first."}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={!hasAnswers || isGenerating}
            aria-busy={isGenerating}
            onClick={() => void handleGenerate()}
          >
            {isGenerating ? (
              <Loader2Icon className="animate-spin" aria-hidden="true" />
            ) : (
              <SparklesIcon aria-hidden="true" />
            )}
            {isGenerating ? "Generating…" : "Generate follow-ups"}
          </Button>
        </div>

        {latestRound === null ? (
          <p className="rounded-2xl border border-dashed p-4 text-center text-xs text-muted-foreground">
            No follow-up round yet. Generate one after the client has saved
            answers to identify details that need factual clarification.
          </p>
        ) : (
          <div className="rounded-2xl border bg-muted/20 p-3 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={statusClass(latestRound.status)}
                >
                  {STATUS_LABELS[latestRound.status]}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(latestRound.created_at)}
                </span>
              </div>
              {latestRound.status === "valid" && latestFollowUps.length > 0 ? (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => void handleCopy(latestRound)}
                >
                  {copiedRoundId === latestRound.id ? (
                    <CheckCircle2Icon aria-hidden="true" />
                  ) : (
                    <CopyIcon aria-hidden="true" />
                  )}
                  {copiedRoundId === latestRound.id
                    ? "Copied"
                    : "Copy questions"}
                </Button>
              ) : null}
            </div>

            {latestRound.status === "valid" && latestFollowUps.length > 0 ? (
              <div className="mt-3 flex flex-col gap-3">
                <FollowUpList followUps={latestFollowUps} />
                <p className="text-xs text-muted-foreground">
                  Cited answer keys:{" "}
                  <span className="font-mono">
                    {latestRound.cited_question_keys.join(", ")}
                  </span>
                </p>
              </div>
            ) : null}

            {latestRound.status === "valid" && latestFollowUps.length === 0 ? (
              <p className="mt-3 flex items-start gap-2.5 rounded-xl border border-emerald-300/70 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100">
                <CheckCircle2Icon
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                The model did not identify any vague answers needing a factual
                follow-up in this round.
              </p>
            ) : null}

            {latestRound.status !== "valid" ? (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100">
                <AlertTriangleIcon
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {latestRound.status === "rejected"
                    ? "The generated follow-ups cited unsupported answers and were rejected. No uncited questions are shown."
                    : "Follow-up questions could not be generated right now. Your saved answers are unchanged."}
                  {latestRound.reason !== null ? (
                    <span className="mt-1 block font-mono text-[11px]">
                      Reason: {latestRound.reason}
                    </span>
                  ) : null}
                </span>
              </div>
            ) : null}
          </div>
        )}

        {history.length > 0 ? (
          <details className="group rounded-2xl border bg-background/50">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <HelpCircleIcon
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                Earlier follow-up rounds ({history.length})
              </span>
              <ChevronDownIcon
                className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <ol className="divide-y border-t" aria-label="Earlier follow-up rounds">
              {history.map((round) => {
                const followUps = parseFollowUpQuestions(round.follow_ups)
                return (
                  <li key={round.id} className="flex flex-col gap-2 px-3 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={statusClass(round.status)}
                      >
                        {STATUS_LABELS[round.status]}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(round.created_at)}
                      </span>
                      {round.status === "valid" ? (
                        <span className="text-xs text-muted-foreground">
                          {String(followUps.length)} question
                          {followUps.length === 1 ? "" : "s"}
                        </span>
                      ) : null}
                    </div>
                    <FollowUpList followUps={followUps} compact />
                  </li>
                )
              })}
            </ol>
          </details>
        ) : null}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Follow-ups are generated only from the client&apos;s supplied answers
          and remain consultant-review material. They are not legal advice, an
          eligibility decision, or coaching to change the facts.
        </p>
      </CardContent>
    </Card>
  )
}
