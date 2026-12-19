"use client"

/**
 * Adversarial courtroom panel for a candidate identity hypothesis.
 *
 * The API returns an immutable record. This panel only presents that record; it
 * never updates the candidate, merges mentions, or makes a review decision.
 */

import { useRef, useState } from "react"
import {
  BadgeCheckIcon,
  CircleAlertIcon,
  GavelIcon,
  Loader2Icon,
  MessageSquareQuoteIcon,
  ScaleIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserCheckIcon,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import { formatDateTime } from "@/lib/format"
import type { AttributeFactRow } from "@/lib/types"
import { cn } from "@/lib/utils"

export type CrossExaminationStatus = "valid" | "rejected" | "not_generated"

export interface CrossExaminationResult {
  readonly id: string
  readonly candidateId: string
  readonly status: CrossExaminationStatus
  readonly advocateSummary: string
  readonly prosecutorSummary: string
  readonly advocateFactIds: readonly string[]
  readonly prosecutorFactIds: readonly string[]
  readonly reason: string | null
  readonly generatedAt: string
  readonly modelId: string
  readonly promptVersion: string
  readonly schemaVersion: string
}

interface CrossExaminationResponse {
  readonly crossExamination: CrossExaminationResult
}

interface CrossExaminationPanelState {
  readonly candidateId: string
  readonly pending: boolean
  readonly result: CrossExaminationResult | null
  readonly errorMessage: string | null
}

function createPanelState(candidateId: string): CrossExaminationPanelState {
  return {
    candidateId,
    pending: false,
    result: null,
    errorMessage: null,
  }
}

export interface CrossExaminationPanelProps {
  readonly candidateId: string
  readonly factsById: ReadonlyMap<string, AttributeFactRow>
  readonly onResult?: (result: CrossExaminationResult) => void
}

function FactChips({
  role,
  factIds,
  factsById,
}: {
  readonly role: "Advocate" | "Prosecutor"
  readonly factIds: readonly string[]
  readonly factsById: ReadonlyMap<string, AttributeFactRow>
}) {
  if (factIds.length === 0) return null

  return (
    <div className="flex flex-col gap-2 border-t border-border/70 pt-3">
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        <MessageSquareQuoteIcon
          className="size-3.5 shrink-0"
          aria-hidden="true"
        />
        Cited deterministic facts
      </p>
      <ul
        aria-label={`${role} cited deterministic facts`}
        className="flex flex-col gap-2"
      >
        {factIds.map((factId) => {
          const fact = factsById.get(factId)
          const attributeType = fact?.attribute_type ?? "unknown attribute"
          const rawValue = fact?.raw_value ?? "fact unavailable"
          const sourceQuote = fact?.source_quote ?? "source quote not recorded"
          const sourcePage =
            fact?.source_page === null || fact === undefined
              ? "page not recorded"
              : `p. ${String(fact.source_page)}`
          const title = `Deterministic extracted fact ${factId} — ${attributeType}: ${rawValue} — “${sourceQuote}” — ${sourcePage}`

          return (
            <li
              key={factId}
              title={title}
              className="min-w-0 rounded-xl bg-muted/45 px-3 py-2 ring-1 ring-border/60"
            >
              <span className="block text-[11px] leading-relaxed font-semibold [overflow-wrap:anywhere] break-words text-foreground">
                {attributeType}: {rawValue}
              </span>
              <span className="mt-0.5 block text-[11px] leading-relaxed [overflow-wrap:anywhere] break-words text-muted-foreground">
                “{sourceQuote}” · {sourcePage}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function ArgumentCard({
  role,
  summary,
  factIds,
  factsById,
  tone,
}: {
  readonly role: "Advocate" | "Prosecutor"
  readonly summary: string
  readonly factIds: readonly string[]
  readonly factsById: ReadonlyMap<string, AttributeFactRow>
  readonly tone: "supporting" | "adversarial"
}) {
  const RoleIcon = tone === "supporting" ? BadgeCheckIcon : ShieldAlertIcon

  return (
    <article
      aria-label={`${role} argument`}
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-2xl bg-card p-3.5 shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10",
        tone === "supporting"
          ? "border-l-4 border-l-primary/70"
          : "border-l-4 border-l-muted-foreground/40"
      )}
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-xl",
              tone === "supporting"
                ? "bg-primary/10 text-primary"
                : "bg-muted text-foreground"
            )}
          >
            <RoleIcon className="size-4" aria-hidden="true" />
          </span>
          <h4 className="text-sm font-semibold tracking-tight break-words">
            {role}
          </h4>
        </div>
        <Badge variant="outline" className="shrink-0">
          {tone === "supporting"
            ? "Supporting evidence"
            : "Conflicting evidence"}
        </Badge>
      </div>

      <p className="text-sm leading-relaxed [overflow-wrap:anywhere] break-words whitespace-pre-line text-foreground">
        {summary}
      </p>

      <FactChips role={role} factIds={factIds} factsById={factsById} />
    </article>
  )
}

function RoleShell({ role }: { readonly role: "Advocate" | "Prosecutor" }) {
  return (
    <article
      aria-label={`${role} role`}
      className="flex min-w-0 items-center gap-2 rounded-2xl border border-dashed bg-muted/20 p-3.5"
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <ScaleIcon className="size-4" aria-hidden="true" />
      </span>
      <h4 className="text-sm font-semibold tracking-tight break-words text-muted-foreground">
        {role}
      </h4>
    </article>
  )
}

export function CrossExaminationPanel({
  candidateId,
  factsById,
  onResult,
}: CrossExaminationPanelProps) {
  const [panelState, setPanelState] = useState(() =>
    createPanelState(candidateId)
  )
  const latestCandidateIdRef = useRef(candidateId)
  latestCandidateIdRef.current = candidateId

  // Reset derived state during render when the selected candidate changes.
  // This avoids retaining one candidate's courtroom result in another candidate's panel.
  if (panelState.candidateId !== candidateId) {
    setPanelState(createPanelState(candidateId))
  }

  const { pending, result, errorMessage } = panelState

  async function crossExamine() {
    if (pending) return

    const targetCandidateId = candidateId
    setPanelState((previous) => ({
      candidateId: targetCandidateId,
      pending: true,
      result:
        previous.candidateId === targetCandidateId ? previous.result : null,
      errorMessage: null,
    }))

    try {
      const response = await apiRequest<CrossExaminationResponse>(
        `/api/candidates/${encodeURIComponent(targetCandidateId)}/cross-examine`,
        { method: "POST" }
      )
      setPanelState((previous) => {
        if (
          previous.candidateId !== targetCandidateId ||
          latestCandidateIdRef.current !== targetCandidateId
        ) {
          return previous
        }
        return {
          ...previous,
          pending: false,
          result: response.crossExamination,
        }
      })
      if (latestCandidateIdRef.current === targetCandidateId) {
        onResult?.(response.crossExamination)
      }
    } catch (error) {
      setPanelState((previous) => {
        if (
          previous.candidateId !== targetCandidateId ||
          latestCandidateIdRef.current !== targetCandidateId
        ) {
          return previous
        }
        return {
          ...previous,
          pending: false,
          errorMessage:
            error instanceof ApiClientError
              ? error.message
              : "Unexpected error — try again in a moment.",
        }
      })
    } finally {
      setPanelState((previous) => {
        if (
          previous.candidateId !== targetCandidateId ||
          latestCandidateIdRef.current !== targetCandidateId
        ) {
          return previous
        }
        return { ...previous, pending: false }
      })
    }
  }

  const validResult =
    errorMessage === null && !pending && result?.status === "valid"
      ? result
      : null

  return (
    <section
      aria-label="Adversarial cross-examination"
      aria-busy={pending}
      className="flex min-w-0 flex-col gap-4 rounded-4xl bg-card p-4 text-card-foreground shadow-md ring-1 ring-foreground/5 dark:ring-foreground/10"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <GavelIcon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
            <h3 className="text-base leading-tight font-semibold tracking-tight [overflow-wrap:anywhere] break-words">
              Adversarial cross-examination
            </h3>
            <Badge
              variant="outline"
              className="shrink-0 gap-1.5 border-primary/30 bg-primary/10 text-primary"
            >
              <SparklesIcon className="size-3" aria-hidden="true" />
              AI-generated
            </Badge>
          </div>
          <p className="mt-1.5 text-sm leading-snug font-semibold [overflow-wrap:anywhere] break-words text-foreground">
            AI-generated adversarial review — not a decision.
          </p>
          <p className="mt-1 text-xs leading-relaxed [overflow-wrap:anywhere] break-words text-muted-foreground">
            The Advocate and Prosecutor can cite only deterministic extracted
            facts.
          </p>
        </div>
      </div>

      <Button
        type="button"
        size="sm"
        disabled={pending}
        onClick={() => void crossExamine()}
        className="w-full"
      >
        {pending ? (
          <>
            <Loader2Icon className="animate-spin" aria-hidden="true" />
            Cross-examining…
          </>
        ) : (
          "Cross-examine"
        )}
      </Button>

      {errorMessage !== null ? (
        <Alert variant="destructive" className="bg-destructive/5">
          <CircleAlertIcon aria-hidden="true" />
          <AlertTitle>Could not cross-examine the candidate.</AlertTitle>
          <AlertDescription>
            <p className="[overflow-wrap:anywhere] break-words">
              {errorMessage}
            </p>
            <p>The deterministic comparison above remains authoritative.</p>
          </AlertDescription>
        </Alert>
      ) : null}

      {errorMessage === null &&
      !pending &&
      result !== null &&
      result.status === "rejected" ? (
        <Alert variant="destructive" className="bg-destructive/5">
          <CircleAlertIcon aria-hidden="true" />
          <AlertTitle>Argument rejected</AlertTitle>
          <AlertDescription>
            <p>No AI argument displayed.</p>
            {result.reason !== null ? (
              <p className="font-mono text-[11px] break-all">{result.reason}</p>
            ) : null}
            <p>
              The AI argument failed grounding validation. The deterministic
              comparison remains authoritative.
            </p>
          </AlertDescription>
        </Alert>
      ) : null}

      {errorMessage === null &&
      !pending &&
      result !== null &&
      result.status === "not_generated" ? (
        <Alert className="bg-muted/35">
          <CircleAlertIcon aria-hidden="true" />
          <AlertTitle>No cross-examination generated</AlertTitle>
          <AlertDescription>
            <p>No AI argument displayed.</p>
            {result.reason !== null ? (
              <p className="font-mono text-[11px] break-all">{result.reason}</p>
            ) : null}
            <p>The deterministic comparison remains authoritative.</p>
          </AlertDescription>
        </Alert>
      ) : null}

      <div
        role="status"
        aria-live="polite"
        aria-label="Cross-examination result"
        className="flex min-w-0 flex-col gap-3"
      >
        {validResult !== null ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/45 px-3 py-2 text-[11px] text-muted-foreground ring-1 ring-border/60">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <ShieldCheckIcon className="size-3.5" aria-hidden="true" />
                Validated citations
              </span>
              <span className="break-words">
                {formatDateTime(validResult.generatedAt)}
              </span>
            </div>

            <div
              role="group"
              aria-label="Advocate and Prosecutor arguments"
              className="grid grid-cols-1 gap-3"
            >
              <ArgumentCard
                role="Advocate"
                factsById={factsById}
                summary={validResult.advocateSummary}
                factIds={validResult.advocateFactIds}
                tone="supporting"
              />
              <ArgumentCard
                role="Prosecutor"
                factsById={factsById}
                summary={validResult.prosecutorSummary}
                factIds={validResult.prosecutorFactIds}
                tone="adversarial"
              />
            </div>

            <p className="border-t border-border/70 pt-3 font-mono text-[11px] leading-relaxed [overflow-wrap:anywhere] break-all text-muted-foreground">
              {validResult.modelId} · {validResult.promptVersion} · schema{" "}
              {validResult.schemaVersion}
            </p>
          </>
        ) : null}
      </div>

      {validResult === null ? (
        <div
          role="group"
          aria-label="Advocate and Prosecutor roles"
          className="grid grid-cols-1 gap-3"
        >
          <RoleShell role="Advocate" />
          <RoleShell role="Prosecutor" />
        </div>
      ) : null}

      <footer className="flex items-start gap-2.5 rounded-2xl bg-muted/45 p-3 ring-1 ring-border/60">
        <UserCheckIcon
          className="mt-0.5 size-4 shrink-0 text-primary"
          aria-hidden="true"
        />
        <p className="text-xs leading-relaxed font-medium [overflow-wrap:anywhere] break-words">
          The human reviewer remains the decision-maker.
        </p>
      </footer>
    </section>
  )
}
