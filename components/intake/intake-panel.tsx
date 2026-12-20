"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2Icon,
  ChevronDownIcon,
  ClipboardListIcon,
  CopyIcon,
  HelpCircleIcon,
  LinkIcon,
  Loader2Icon,
  MessageSquareTextIcon,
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { useToastManager } from "@/components/ui/toast"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import { formatDateTime } from "@/lib/format"
import { parseIntakeSummary, type IntakeSummary } from "@/lib/intake/summary"
import type { Playbook } from "@/lib/playbooks/catalog"
import type {
  IntakeAnswerRow,
  IntakeLinkResponse,
  IntakeSessionRow,
  IntakeSessionStatus,
} from "@/lib/types"

const STATUS_LABELS: Readonly<Record<IntakeSessionStatus, string>> = {
  open: "Open",
  completed: "Completed",
  revoked: "Revoked",
  expired: "Expired",
}

function storedSummary(session: IntakeSessionRow | null): IntakeSummary | null {
  if (session === null || session.summary_status !== "valid") return null
  return parseIntakeSummary(session.summary)
}

function summaryBadge(
  session: IntakeSessionRow | null,
  summary: IntakeSummary | null,
  answerCount: number
): string {
  if (summary !== null) return "AI brief ready"
  if (session === null) return "Not started"
  if (session.summary_status === "rejected") return "Brief rejected"
  if (session.status === "completed") return "Brief unavailable"
  if (answerCount === 0) return "Not started"
  return "In progress"
}

export interface IntakePanelProps {
  readonly caseId: string
  readonly playbook: Playbook
  readonly session: IntakeSessionRow | null
  readonly answers: readonly IntakeAnswerRow[]
}

export function IntakePanel({
  caseId,
  playbook,
  session,
  answers,
}: IntakePanelProps) {
  const router = useRouter()
  const toastManager = useToastManager()
  const [linkUrl, setLinkUrl] = useState<string | null>(null)
  const [expiresAt, setExpiresAt] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [copied, setCopied] = useState(false)
  const summary = storedSummary(session)
  const answerByKey = new Map(
    answers.map((answer) => [answer.question_key, answer] as const)
  )
  const totalQuestions = playbook.questions.length
  const progressPercent =
    totalQuestions === 0
      ? 0
      : Math.round((answers.length / totalQuestions) * 100)
  const hasExistingSession = session !== null || linkUrl !== null
  const isCompletedWithoutSummary =
    session?.status === "completed" && summary === null

  async function handleCreateLink() {
    if (isCreating) return
    setIsCreating(true)
    setCopied(false)
    try {
      const result = await apiRequest<IntakeLinkResponse>(
        `/api/cases/${caseId}/intake-link`,
        { method: "POST" }
      )
      setLinkUrl(new URL(result.path, window.location.origin).toString())
      setExpiresAt(result.expiresAt)
      toastManager.add({
        title: "Client intake link created",
        description:
          "Previous active intake links for this case were replaced.",
        type: "success",
      })
      router.refresh()
    } catch (error) {
      toastManager.add({
        title: "Could not create intake link",
        description:
          error instanceof ApiClientError
            ? error.message
            : "Try again in a moment.",
        type: "error",
      })
    } finally {
      setIsCreating(false)
    }
  }

  async function handleCopyLink() {
    if (linkUrl === null) return
    try {
      await navigator.clipboard.writeText(linkUrl)
      setCopied(true)
      toastManager.add({ title: "Intake link copied", type: "success" })
    } catch {
      toastManager.add({
        title: "Copy failed",
        description: "Select the link and copy it manually.",
        type: "error",
      })
    }
  }

  return (
    <Card size="sm" aria-label="Client intake">
      <CardHeader>
        <CardTitle
          role="heading"
          aria-level={2}
          className="flex items-center gap-2 text-base"
        >
          <ClipboardListIcon
            className="size-4 text-primary"
            aria-hidden="true"
          />
          Client intake
        </CardTitle>
        <CardDescription>
          <span className="font-medium text-foreground">{playbook.name}</span> ·
          v{playbook.version} · {playbook.countryName} — {playbook.routeName}
        </CardDescription>
        <CardAction>
          {session !== null ? (
            <Badge variant="outline">{STATUS_LABELS[session.status]}</Badge>
          ) : (
            <span className="text-xs text-muted-foreground">
              No link created
            </span>
          )}
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 rounded-2xl border bg-muted/30 p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-xl min-w-0">
              <p className="text-sm font-medium">AI-guided intake interview</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                The client answers factual questions one at a time. Review the
                generated case brief first; raw answers stay available when you
                need the source detail.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={hasExistingSession ? "outline" : "default"}
              disabled={isCreating}
              aria-busy={isCreating}
              onClick={() => void handleCreateLink()}
            >
              {isCreating ? (
                <Loader2Icon className="animate-spin" aria-hidden="true" />
              ) : (
                <LinkIcon aria-hidden="true" />
              )}
              {isCreating
                ? "Creating…"
                : hasExistingSession
                  ? "Replace intake link"
                  : "Create client intake link"}
            </Button>
          </div>

          {linkUrl !== null ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="client-intake-link" className="text-xs">
                Client intake link
              </Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="client-intake-link"
                  value={linkUrl}
                  readOnly
                  onFocus={(event) => event.currentTarget.select()}
                  className="min-w-0 flex-1 font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopyLink()}
                >
                  {copied ? (
                    <CheckCircle2Icon aria-hidden="true" />
                  ) : (
                    <CopyIcon aria-hidden="true" />
                  )}
                  {copied ? "Copied" : "Copy link"}
                </Button>
              </div>
              {expiresAt !== null ? (
                <p className="text-xs text-muted-foreground">
                  Link expires {formatDateTime(expiresAt)}. Share it only with
                  this client.
                </p>
              ) : null}
            </div>
          ) : session !== null ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              For security, the full link is shown only when it is created.
              Replacing it generates a new link and stops the previous active
              link from working.
            </p>
          ) : null}
        </div>

        {session !== null ? (
          <div className="flex flex-col gap-4 rounded-2xl border p-3 sm:p-4">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Interview progress</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {answers.length} of {totalQuestions} answers saved
                    {session.completed_at !== null
                      ? ` · submitted ${formatDateTime(session.completed_at)}`
                      : ` · expires ${formatDateTime(session.expires_at)}`}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className={
                    summary !== null
                      ? "border-emerald-300/70 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
                      : session.summary_status === "rejected"
                        ? "border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
                        : undefined
                  }
                >
                  {summaryBadge(session, summary, answers.length)}
                </Badge>
              </div>
              <Progress
                value={session.status === "completed" ? 100 : progressPercent}
                aria-label="Intake completion"
                aria-valuetext={`${answers.length} of ${totalQuestions} answers saved`}
              />
            </div>

            {summary !== null ? (
              <div className="flex flex-col gap-4 border-t pt-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold">
                      AI-generated case brief
                    </h3>
                    <Badge variant="outline">AI-generated</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Generated only from the client&apos;s answers. Deterministic
                    answers remain authoritative.
                  </p>
                </div>
                <p className="max-w-prose text-sm leading-relaxed">
                  {summary.overview}
                </p>

                <div>
                  <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Key facts
                  </h4>
                  <dl className="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    {summary.keyFacts.map((fact) => (
                      <div
                        key={`${fact.label}-${fact.value}`}
                        className="min-w-0"
                      >
                        <dt className="text-xs font-medium text-muted-foreground">
                          {fact.label}
                        </dt>
                        <dd className="mt-0.5 text-sm leading-snug break-words">
                          {fact.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {summary.followUpQuestions.length > 0 ? (
                  <div>
                    <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      Follow-up questions
                    </h4>
                    <ul className="mt-2 flex flex-col gap-3">
                      {summary.followUpQuestions.map((followUp) => (
                        <li
                          key={followUp.question}
                          className="flex items-start gap-2.5"
                        >
                          <HelpCircleIcon
                            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-sm leading-snug font-medium">
                              {followUp.question}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                              {followUp.reason}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : isCompletedWithoutSummary ? (
              <p
                role="status"
                className="rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
              >
                {session.summary_status === "rejected"
                  ? "The AI brief was rejected because it did not cite the supplied answers correctly. Every answer is still saved for review."
                  : "The AI brief was not generated. Every answer is still saved for review."}
              </p>
            ) : null}

            {answers.length > 0 ? (
              <details
                className="group rounded-xl border bg-background/50"
                open={summary === null}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2">
                    <MessageSquareTextIcon
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="group-open:hidden">
                      View all {answers.length} client answers
                    </span>
                    <span className="hidden group-open:inline">
                      Hide client answers
                    </span>
                  </span>
                  <ChevronDownIcon
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <ol
                  className="divide-y border-t"
                  aria-label="Client intake answers"
                >
                  {playbook.questions.map((question) => {
                    const answer = answerByKey.get(question.key)
                    if (answer === undefined) return null
                    return (
                      <li key={question.key} className="px-3 py-3 text-sm">
                        <p className="text-xs font-medium text-muted-foreground">
                          {question.prompt}
                        </p>
                        <p className="mt-1 break-words whitespace-pre-wrap">
                          {answer.answer_text}
                        </p>
                      </li>
                    )
                  })}
                </ol>
              </details>
            ) : null}
          </div>
        ) : null}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Starter playbook only — verify every question and checklist item
          against current official requirements. This intake is not legal
          advice, an eligibility decision, or an approval prediction.
        </p>
      </CardContent>
    </Card>
  )
}
