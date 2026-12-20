"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  CheckIcon,
  Clock3Icon,
  HelpCircleIcon,
  Loader2Icon,
  ShieldCheckIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Progress } from "@/components/ui/progress"
import { Textarea } from "@/components/ui/textarea"
import { useToastManager } from "@/components/ui/toast"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import { validateIntakeAnswer } from "@/lib/intake/answers"
import type { IntakeSummary } from "@/lib/intake/summary"
import type { Playbook } from "@/lib/playbooks/catalog"
import type {
  IntakeAnswerResponse,
  IntakeCompleteResponse,
  IntakeSummaryStatus,
} from "@/lib/types"

export interface ClientIntakeInterviewProps {
  readonly token: string
  readonly caseTitle: string
  readonly clientName: string | null
  readonly playbook: Playbook
  readonly initialAnswers: Readonly<Record<string, string>>
  readonly initialCompleted: boolean
  readonly initialSummary: IntakeSummary | null
  readonly summaryStatus: IntakeSummaryStatus
}

export function ClientIntakeInterview({
  token,
  caseTitle,
  clientName,
  playbook,
  initialAnswers,
  initialCompleted,
  initialSummary,
  summaryStatus: initialSummaryStatus,
}: ClientIntakeInterviewProps) {
  const router = useRouter()
  const toastManager = useToastManager()
  const questions = playbook.questions
  const firstUnansweredIndex = useMemo(() => {
    const index = questions.findIndex(
      (question) => (initialAnswers[question.key] ?? "").trim().length === 0
    )
    return index === -1 ? Math.max(0, questions.length - 1) : index
  }, [initialAnswers, questions])

  const [started, setStarted] = useState(
    initialCompleted || Object.keys(initialAnswers).length > 0
  )
  const [currentIndex, setCurrentIndex] = useState(firstUnansweredIndex)
  const [answers, setAnswers] = useState<Record<string, string>>({
    ...initialAnswers,
  })
  const [draft, setDraft] = useState(
    initialAnswers[questions[firstUnansweredIndex]?.key ?? ""] ?? ""
  )
  const [completed, setCompleted] = useState(initialCompleted)
  const [summary, setSummary] = useState<IntakeSummary | null>(initialSummary)
  const [summaryStatus, setSummaryStatus] = useState(initialSummaryStatus)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const currentQuestion = questions[currentIndex]
  const progressValue =
    questions.length === 0
      ? 0
      : Math.round(((currentIndex + 1) / questions.length) * 100)
  const estimatedMinutes = Math.max(3, Math.ceil(questions.length * 0.4))
  const isLastQuestion = currentIndex === questions.length - 1

  function moveToIndex(nextIndex: number) {
    setCurrentIndex(nextIndex)
    setDraft(answers[questions[nextIndex]?.key ?? ""] ?? "")
    setErrorMessage(null)
  }

  async function handleContinue() {
    if (currentQuestion === undefined || isSaving) return
    const validation = validateIntakeAnswer(currentQuestion, draft)
    if (!validation.valid) {
      setErrorMessage(
        validation.reason === "required"
          ? "This answer is required."
          : validation.reason === "invalid_date"
            ? "Enter a valid date in YYYY-MM-DD format."
            : validation.reason === "invalid_option"
              ? "Choose one of the available options."
              : "The answer is too long. Shorten it and try again."
      )
      return
    }

    setErrorMessage(null)
    setIsSaving(true)
    try {
      await apiRequest<IntakeAnswerResponse>(
        `/api/intake/${encodeURIComponent(token)}/answers`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question_key: currentQuestion.key,
            answer: validation.value,
          }),
        }
      )
      const nextAnswers = {
        ...answers,
        [currentQuestion.key]: validation.value,
      }
      setAnswers(nextAnswers)

      if (currentIndex < questions.length - 1) {
        setCurrentIndex(currentIndex + 1)
        setDraft(nextAnswers[questions[currentIndex + 1]?.key ?? ""] ?? "")
        return
      }

      const completedResult = await apiRequest<IntakeCompleteResponse>(
        `/api/intake/${encodeURIComponent(token)}/complete`,
        { method: "POST" }
      )
      setCompleted(true)
      setSummary(completedResult.summary.summary)
      setSummaryStatus(completedResult.summary.status)
      toastManager.add({
        title: "Interview submitted",
        description: "Your answers are saved for your consultant to review.",
        type: "success",
      })
      router.refresh()
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError
          ? error.message
          : "Could not save your answer. Try again."
      )
    } finally {
      setIsSaving(false)
    }
  }

  if (completed) {
    return (
      <div className="min-h-svh bg-muted/25">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
          <header className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheckIcon
                className="size-5 text-primary"
                aria-hidden="true"
              />
              Secure intake interview
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Interview submitted
            </h1>
            <p className="text-sm text-muted-foreground">
              {clientName !== null ? `For ${clientName} · ` : ""}
              {caseTitle}
            </p>
          </header>

          <div
            role="note"
            className="rounded-2xl border border-emerald-300/70 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100"
          >
            <span className="inline-flex items-start gap-2">
              <CheckCircle2Icon
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              Your answers are saved. Your consultant will review them. This
              interview does not provide legal advice or predict an approval
              outcome.
            </span>
          </div>

          {summaryStatus === "valid" && summary !== null ? (
            <Card size="sm">
              <CardHeader>
                <CardTitle role="heading" aria-level={2} className="text-base">
                  Case brief
                </CardTitle>
                <CardDescription>
                  AI-generated from your answers for consultant review — not a
                  legal determination.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <p className="max-w-prose text-sm leading-relaxed">
                  {summary.overview}
                </p>

                <div>
                  <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Key facts you shared
                  </h3>
                  <dl className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2">
                    {summary.keyFacts.map((fact) => (
                      <div
                        key={`${fact.label}-${fact.value}`}
                        className="min-w-0"
                      >
                        <dt className="text-xs font-medium text-muted-foreground">
                          {fact.label}
                        </dt>
                        <dd className="mt-1 text-sm leading-snug break-words">
                          {fact.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {summary.followUpQuestions.length > 0 ? (
                  <div>
                    <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      Possible follow-up questions
                    </h3>
                    <ul className="mt-3 flex flex-col gap-3">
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
              </CardContent>
            </Card>
          ) : (
            <Card size="sm">
              <CardContent className="py-4 text-sm text-muted-foreground">
                A summary could not be generated automatically, but every answer
                was saved for your consultant to review.
              </CardContent>
            </Card>
          )}

          <div className="rounded-2xl border bg-muted/30 px-4 py-3 text-sm">
            <p className="font-medium">What happens next</p>
            <p className="mt-1 text-muted-foreground">
              Your consultant will compare this brief with your documents and
              contact you if anything needs clarification. You can close this
              page.
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (!started) {
    return (
      <div className="min-h-svh bg-muted/25">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
          <header className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheckIcon
                className="size-5 text-primary"
                aria-hidden="true"
              />
              Secure intake interview
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Before you begin
            </h1>
            <p className="text-sm text-muted-foreground">
              {clientName !== null ? `Prepared for ${clientName} · ` : ""}
              {caseTitle}
            </p>
          </header>

          <Card size="sm">
            <CardHeader>
              <CardTitle role="heading" aria-level={2} className="text-base">
                {playbook.name}
              </CardTitle>
              <CardDescription>
                {playbook.countryName} · {playbook.routeName} ·{" "}
                {playbook.applicantProfile}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <Clock3Icon className="size-4" aria-hidden="true" />
                {questions.length} short questions · about {estimatedMinutes}{" "}
                minutes
              </p>
              <p className="max-w-prose text-sm leading-relaxed">
                This interview asks factual questions about your background and
                plans. Your consultant will review your answers and documents.
                It does not decide eligibility, provide legal advice, or predict
                approval.
              </p>

              <div>
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  You&apos;ll be asked about
                </p>
                <ul className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
                  {[
                    "Identity and passport details",
                    "Education, work and funding",
                    "Purpose and documents you have",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckIcon
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div
                role="note"
                className="rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
              >
                Use this private link only for this case. Do not forward it. You
                can return to this link and continue later while it remains
                active.
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {playbook.verificationNote}
              </p>
              <Button type="button" onClick={() => setStarted(true)}>
                Start interview
                <ArrowRightIcon aria-hidden="true" />
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (currentQuestion === undefined) {
    return (
      <div className="mx-auto max-w-2xl p-6 text-sm text-muted-foreground">
        This interview has no questions configured. Contact your consultant.
      </div>
    )
  }

  const helpId = `intake-help-${currentQuestion.key}`
  const requirementId = `intake-requirement-${currentQuestion.key}`
  const errorId = `intake-error-${currentQuestion.key}`
  const describedBy = [
    helpId,
    requirementId,
    errorMessage !== null ? errorId : null,
  ]
    .filter((value): value is string => value !== null)
    .join(" ")

  return (
    <div className="min-h-svh bg-muted/25">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheckIcon
              className="size-5 text-primary"
              aria-hidden="true"
            />
            Secure intake interview
          </div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Tell us about your application
          </h1>
          <p className="text-sm text-muted-foreground">
            {clientName !== null ? `For ${clientName} · ` : ""}
            {caseTitle}
          </p>
        </header>

        <Card size="sm">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="outline">
                Question {currentIndex + 1} of {questions.length}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {playbook.name}
              </span>
            </div>
            <Progress
              value={progressValue}
              aria-label="Interview progress"
              aria-valuetext={`Question ${currentIndex + 1} of ${questions.length}`}
            />
            <p className="sr-only" role="status" aria-live="polite">
              Step {currentIndex + 1} of {questions.length}:{" "}
              {currentQuestion.prompt}
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-lg leading-snug font-semibold">
                {currentQuestion.prompt}
              </h2>
              <p
                id={helpId}
                className="max-w-prose text-sm leading-relaxed text-muted-foreground"
              >
                {currentQuestion.helpText}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="intake-answer">Your answer</Label>
              {currentQuestion.type === "long_text" ? (
                <Textarea
                  id="intake-answer"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={currentQuestion.maxLength}
                  rows={5}
                  aria-invalid={errorMessage !== null || undefined}
                  aria-describedby={describedBy}
                />
              ) : currentQuestion.type === "single_select" ||
                currentQuestion.type === "boolean" ? (
                <NativeSelect
                  id="intake-answer"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  className="w-full"
                  aria-invalid={errorMessage !== null || undefined}
                  aria-describedby={describedBy}
                >
                  <NativeSelectOption value="">
                    {currentQuestion.required
                      ? "Choose an option"
                      : "Not answered"}
                  </NativeSelectOption>
                  {currentQuestion.options.map((option) => (
                    <NativeSelectOption key={option.value} value={option.value}>
                      {option.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : (
                <Input
                  id="intake-answer"
                  type={currentQuestion.type === "date" ? "date" : "text"}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={
                    currentQuestion.type === "date"
                      ? undefined
                      : currentQuestion.maxLength
                  }
                  aria-invalid={errorMessage !== null || undefined}
                  aria-describedby={describedBy}
                />
              )}
              <p id={requirementId} className="text-xs text-muted-foreground">
                {currentQuestion.required ? "Required" : "Optional"} · You can
                go back and edit earlier answers.
              </p>
            </div>

            {errorMessage !== null ? (
              <p id={errorId} role="alert" className="text-sm text-destructive">
                {errorMessage}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={currentIndex === 0 || isSaving}
                onClick={() => moveToIndex(currentIndex - 1)}
              >
                <ArrowLeftIcon aria-hidden="true" />
                Back
              </Button>
              <Button
                type="button"
                disabled={isSaving}
                aria-busy={isSaving}
                onClick={() => void handleContinue()}
              >
                {isSaving ? (
                  <Loader2Icon className="animate-spin" aria-hidden="true" />
                ) : null}
                {isLastQuestion
                  ? isSaving
                    ? "Submitting…"
                    : "Submit interview"
                  : isSaving
                    ? "Saving…"
                    : "Continue"}
                {!isSaving ? <ArrowRightIcon aria-hidden="true" /> : null}
              </Button>
            </div>

            {isLastQuestion && isSaving ? (
              <p
                role="status"
                aria-live="polite"
                className="text-xs text-muted-foreground"
              >
                Saving your answers and preparing your case brief. This can take
                a few seconds.
              </p>
            ) : null}
          </CardContent>
        </Card>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Your consultant will review these answers. This interview is not legal
          advice and does not predict an immigration outcome.
        </p>
      </div>
    </div>
  )
}
