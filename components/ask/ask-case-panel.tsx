"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangleIcon,
  Loader2Icon,
  MessageSquareTextIcon,
  QuoteIcon,
  SendIcon,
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
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useToastManager } from "@/components/ui/toast"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import type { CaseCitation, CaseSourceKind } from "@/lib/ask/types"
import { parseCaseCitations } from "@/lib/ask/validation"
import { formatDateTime } from "@/lib/format"
import type { AskCaseResponse, CaseQuestionRow } from "@/lib/types"

const SUGGESTED_QUESTIONS = [
  "Which required checklist items are still missing?",
  "What open QA findings remain in this packet?",
  "Where do the client's answers conflict with the documents?",
  "What does the passport say about the applicant's name?",
] as const

const SOURCE_KIND_LABELS: Readonly<Record<CaseSourceKind, string>> = {
  intake_answer: "Client intake",
  document: "Document",
  document_fact: "Extracted fact",
  checklist_item: "Checklist",
  qa_finding: "QA finding",
}

const STATUS_LABELS: Readonly<Record<CaseQuestionRow["status"], string>> = {
  answered: "Grounded answer",
  insufficient_evidence: "Insufficient evidence",
  rejected: "Citations rejected",
  not_generated: "Not generated",
}

function statusClass(status: CaseQuestionRow["status"]): string {
  if (status === "answered") {
    return "border-emerald-300/70 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
  }
  if (status === "insufficient_evidence" || status === "rejected") {
    return "border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
  }
  return "border-border bg-muted text-muted-foreground"
}

function CitationItem({ citation }: { readonly citation: CaseCitation }) {
  return (
    <li className="rounded-xl border bg-background/70 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{SOURCE_KIND_LABELS[citation.kind]}</Badge>
        <span className="text-sm font-medium break-words">
          {citation.label}
        </span>
      </div>
      <blockquote className="mt-1.5 flex gap-2 text-xs leading-relaxed text-muted-foreground">
        <QuoteIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span className="break-words">{citation.excerpt}</span>
      </blockquote>
    </li>
  )
}

function CitationList({
  citations,
}: {
  readonly citations: readonly CaseCitation[]
}) {
  if (citations.length === 0) return null
  const visible = citations.length > 4 ? citations.slice(0, 4) : citations
  const remaining = citations.length > 4 ? citations.slice(4) : []
  return (
    <div>
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        Sources · {citations.length}
      </p>
      <ul className="mt-2 flex flex-col gap-2" aria-label="Answer sources">
        {visible.map((citation) => (
          <CitationItem key={citation.id} citation={citation} />
        ))}
      </ul>
      {remaining.length > 0 ? (
        <details className="group mt-2 rounded-xl border bg-background/40">
          <summary className="cursor-pointer list-none px-3 py-2 text-xs font-medium text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
            Show {remaining.length} more source
            {remaining.length === 1 ? "" : "s"}
          </summary>
          <ul
            className="flex flex-col gap-2 border-t p-2"
            aria-label="Additional answer sources"
          >
            {remaining.map((citation) => (
              <CitationItem key={citation.id} citation={citation} />
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  )
}

function QuestionAnswer({
  record,
  compact = false,
}: {
  readonly record: CaseQuestionRow
  readonly compact?: boolean
}) {
  const citations = parseCaseCitations(record.citations)
  const isAnswered = record.status === "answered"
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">Question</p>
          <p className="mt-0.5 text-sm font-medium break-words">
            {record.question}
          </p>
        </div>
        <Badge variant="outline" className={statusClass(record.status)}>
          {STATUS_LABELS[record.status]}
        </Badge>
      </div>

      {isAnswered && record.answer !== null ? (
        <p className="text-sm leading-relaxed whitespace-pre-wrap">
          {record.answer}
        </p>
      ) : null}

      {record.status === "insufficient_evidence" && record.answer !== null ? (
        <div
          role="status"
          className="flex gap-2.5 rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <AlertTriangleIcon
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <span>{record.answer}</span>
        </div>
      ) : null}

      {record.status === "rejected" || record.status === "not_generated" ? (
        <div
          role="status"
          className="rounded-xl border bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground"
        >
          {record.status === "rejected"
            ? "The model response cited unsupported evidence and was rejected. No uncited answer is shown."
            : "A grounded answer could not be generated right now. Your case data is unchanged."}
          {record.reason !== null ? (
            <span className="mt-1 block font-mono text-[11px]">
              Reason: {record.reason}
            </span>
          ) : null}
        </div>
      ) : null}

      {!compact && isAnswered ? <CitationList citations={citations} /> : null}
      {compact && citations.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Cited {citations.length} source{citations.length === 1 ? "" : "s"}:{" "}
          {citations.map((citation) => citation.label).join(" · ")}
        </p>
      ) : null}
      <p className="text-[11px] text-muted-foreground">
        Asked {formatDateTime(record.created_at)}
      </p>
    </div>
  )
}

export interface AskCasePanelProps {
  readonly caseId: string
  readonly initialQuestions: readonly CaseQuestionRow[]
}

export function AskCasePanel({
  caseId,
  initialQuestions,
}: AskCasePanelProps) {
  const router = useRouter()
  const toastManager = useToastManager()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [question, setQuestion] = useState("")
  const [isAsking, setIsAsking] = useState(false)
  const [latest, setLatest] = useState<CaseQuestionRow | null>(null)

  const questions =
    latest === null
      ? initialQuestions
      : [latest, ...initialQuestions.filter((item) => item.id !== latest.id)]
  const latestRecord = questions[0] ?? null
  const history = questions.slice(1)

  function chooseSuggestion(suggestion: string) {
    setQuestion(suggestion)
    textareaRef.current?.focus()
  }

  async function handleAsk(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = question.trim()
    if (trimmed.length < 3 || isAsking) return
    setIsAsking(true)
    try {
      const response = await apiRequest<AskCaseResponse>(
        `/api/cases/${caseId}/ask`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: trimmed }),
        }
      )
      setLatest(response.question)
      setQuestion("")
      if (response.question.status === "rejected") {
        toastManager.add({
          title: "Answer rejected by citation check",
          description:
            "No unsupported answer was shown. Try rephrasing the question.",
          type: "warning",
        })
      }
      router.refresh()
    } catch (error) {
      toastManager.add({
        title: "Could not ask the case",
        description:
          error instanceof ApiClientError
            ? error.message
            : "Try again in a moment.",
        type: "error",
      })
    } finally {
      setIsAsking(false)
    }
  }

  return (
    <Card size="sm" aria-label="Ask the case">
      <CardHeader>
        <CardTitle
          role="heading"
          aria-level={2}
          className="flex items-center gap-2 text-base"
        >
          <MessageSquareTextIcon
            className="size-4 text-primary"
            aria-hidden="true"
          />
          Ask the case
        </CardTitle>
        <CardDescription>
          Ask a factual question grounded only in this case&apos;s intake
          answers, extracted facts, checklist state, and QA findings. Every
          answer must cite its sources or say the evidence is insufficient.
        </CardDescription>
        <CardAction>
          <Badge variant="outline">
            <SparklesIcon aria-hidden="true" />
            Cited answers
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2" aria-label="Suggested questions">
          {SUGGESTED_QUESTIONS.map((suggestion) => (
            <Button
              key={suggestion}
              type="button"
              size="xs"
              variant="outline"
              className="h-auto max-w-full py-1.5 text-left leading-snug whitespace-normal"
              onClick={() => chooseSuggestion(suggestion)}
            >
              {suggestion}
            </Button>
          ))}
        </div>

        <form onSubmit={(event) => void handleAsk(event)} className="flex flex-col gap-2">
          <Label htmlFor="case-question" className="text-xs">
            Question about this case
          </Label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Textarea
              ref={textareaRef}
              id="case-question"
              value={question}
              onChange={(event) => setQuestion(event.currentTarget.value)}
              placeholder="e.g. Which documents contradict the client's stated date of birth?"
              maxLength={500}
              rows={2}
              className="min-h-20 flex-1"
            />
            <Button
              type="submit"
              disabled={question.trim().length < 3 || isAsking}
              aria-busy={isAsking}
              className="sm:mb-0.5"
            >
              {isAsking ? (
                <Loader2Icon className="animate-spin" aria-hidden="true" />
              ) : (
                <SendIcon aria-hidden="true" />
              )}
              {isAsking ? "Searching evidence…" : "Ask case"}
            </Button>
          </div>
        </form>

        {latestRecord !== null ? (
          <div className="rounded-2xl border bg-muted/20 p-3 sm:p-4">
            <QuestionAnswer record={latestRecord} />
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed p-4 text-center text-xs text-muted-foreground">
            No questions yet. Ask something specific, or choose a suggested
            question above to see how citations work.
          </p>
        )}

        {history.length > 0 ? (
          <details className="group rounded-2xl border bg-background/50">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <span>Earlier questions ({history.length})</span>
              <span className="text-xs text-muted-foreground group-open:hidden">
                Show
              </span>
              <span className="hidden text-xs text-muted-foreground group-open:inline">
                Hide
              </span>
            </summary>
            <ol className="divide-y border-t" aria-label="Earlier case questions">
              {history.map((record) => (
                <li key={record.id} className="px-3 py-3 sm:px-4">
                  <QuestionAnswer record={record} compact />
                </li>
              ))}
            </ol>
          </details>
        ) : null}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Answers are a retrieval and review aid for the consultant, not legal
          advice, an eligibility decision, or an approval prediction. Verify
          every cited source before relying on it.
        </p>
      </CardContent>
    </Card>
  )
}
