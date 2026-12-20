"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2Icon,
  ClipboardListIcon,
  CopyIcon,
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
import { useToastManager } from "@/components/ui/toast"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import { formatDateTime } from "@/lib/format"
import type { IntakeSummary } from "@/lib/intake/summary"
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
  if (
    session === null ||
    session.summary_status !== "valid" ||
    session.summary === null ||
    typeof session.summary !== "object" ||
    Array.isArray(session.summary)
  ) {
    return null
  }
  return session.summary as unknown as IntakeSummary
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
        <CardTitle className="flex items-center gap-2 text-base">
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
        <div className="flex flex-col gap-2 rounded-2xl border bg-muted/30 p-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium">AI-guided intake interview</p>
              <p className="text-xs text-muted-foreground">
                The client answers factual questions one at a time. Answers, an
                AI-generated case brief, and follow-up questions appear here for
                consultant review.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={isCreating}
              aria-busy={isCreating}
              onClick={() => void handleCreateLink()}
            >
              {isCreating ? (
                <Loader2Icon className="animate-spin" aria-hidden="true" />
              ) : (
                <LinkIcon aria-hidden="true" />
              )}
              {linkUrl === null
                ? "Create client intake link"
                : "Create new intake link"}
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
          ) : null}
        </div>

        {session !== null ? (
          <div className="flex flex-col gap-3 rounded-2xl border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">Interview status</p>
                <p className="text-xs text-muted-foreground">
                  {answers.length} of {playbook.questions.length} answers saved
                  {session.completed_at !== null
                    ? ` · submitted ${formatDateTime(session.completed_at)}`
                    : session.expires_at !== undefined
                      ? ` · expires ${formatDateTime(session.expires_at)}`
                      : ""}
                </p>
              </div>
              {summary !== null ? (
                <Badge
                  variant="outline"
                  className="border-emerald-300/70 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
                >
                  AI brief ready
                </Badge>
              ) : session.summary_status === "rejected" ? (
                <Badge
                  variant="outline"
                  className="border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
                >
                  Brief rejected
                </Badge>
              ) : (
                <Badge variant="outline">Answers saved</Badge>
              )}
            </div>

            {answers.length > 0 ? (
              <div className="flex flex-col gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                  <MessageSquareTextIcon
                    className="size-4"
                    aria-hidden="true"
                  />
                  Client answers
                </h3>
                <ul
                  className="flex flex-col gap-2"
                  aria-label="Client intake answers"
                >
                  {playbook.questions.map((question) => {
                    const answer = answerByKey.get(question.key)
                    if (answer === undefined) return null
                    return (
                      <li
                        key={question.key}
                        className="rounded-xl border bg-background/60 p-3 text-sm"
                      >
                        <p className="font-medium">{question.prompt}</p>
                        <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                          {answer.answer_text}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : null}

            {summary !== null ? (
              <div className="flex flex-col gap-3 rounded-xl border bg-background/60 p-3">
                <div>
                  <h3 className="text-sm font-semibold">
                    AI-generated case brief
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Generated only from the client&apos;s answers. Deterministic
                    answers remain authoritative.
                  </p>
                </div>
                <p className="text-sm leading-relaxed">{summary.overview}</p>
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Key facts
                  </p>
                  <ul className="flex flex-col gap-2">
                    {summary.keyFacts.map((fact) => (
                      <li
                        key={`${fact.label}-${fact.value}`}
                        className="rounded-lg border p-2.5 text-sm"
                      >
                        <p className="font-medium">{fact.label}</p>
                        <p className="text-muted-foreground">{fact.value}</p>
                      </li>
                    ))}
                  </ul>
                </div>
                {summary.followUpQuestions.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      Follow-up questions
                    </p>
                    <ul className="flex flex-col gap-2">
                      {summary.followUpQuestions.map((followUp) => (
                        <li
                          key={followUp.question}
                          className="rounded-lg border p-2.5 text-sm"
                        >
                          <p className="font-medium">{followUp.question}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {followUp.reason}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : session.summary_status !== "not_generated" ? (
              <p className="rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100">
                The AI brief could not be validated. All answers are still saved
                for review.
              </p>
            ) : null}
          </div>
        ) : null}

        <p className="text-xs text-muted-foreground">
          Starter playbook only — verify every question and checklist item
          against current official requirements. This intake is not legal
          advice, an eligibility decision, or an approval prediction.
        </p>
      </CardContent>
    </Card>
  )
}
