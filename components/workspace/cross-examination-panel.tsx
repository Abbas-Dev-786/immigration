"use client"

/**
 * Adversarial courtroom panel for a candidate identity hypothesis.
 *
 * The API returns an immutable record. This panel only presents that record; it
 * never updates the candidate, merges mentions, or makes a review decision.
 */

import { useRef, useState } from "react"
import { GavelIcon, Loader2Icon, ShieldCheckIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import { formatDateTime } from "@/lib/format"
import type { AttributeFactRow } from "@/lib/types"
import { cn } from "@/lib/utils"

type CrossExaminationStatus = "valid" | "rejected" | "not_generated"

interface CrossExaminationResult {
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
}

function FactChips({
  factIds,
  factsById,
}: {
  readonly factIds: readonly string[]
  readonly factsById: ReadonlyMap<string, AttributeFactRow>
}) {
  if (factIds.length === 0) return null

  return (
    <div className="flex flex-wrap gap-1.5">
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
          <span
            key={factId}
            title={title}
            className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full border bg-muted/60 px-2 py-0.5 font-mono text-[11px]"
          >
            <span>
              {attributeType}: {rawValue}
            </span>
            <span className="text-muted-foreground">
              “{sourceQuote}” · {sourcePage}
            </span>
          </span>
        )
      })}
    </div>
  )
}

function ArgumentColumn({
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
  return (
    <article
      aria-label={`${role} argument`}
      className={cn(
        "flex flex-col gap-2 rounded-2xl border p-3",
        tone === "supporting"
          ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-500/40 dark:bg-emerald-950/20"
          : "border-red-200 bg-red-50/50 dark:border-red-500/40 dark:bg-red-950/20"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">{role}</h4>
        <Badge variant="outline">
          {tone === "supporting"
            ? "Supporting evidence"
            : "Conflicting evidence"}
        </Badge>
      </div>
      <p className="text-sm whitespace-pre-line text-foreground">{summary}</p>
      <FactChips factIds={factIds} factsById={factsById} />
    </article>
  )
}

export function CrossExaminationPanel({
  candidateId,
  factsById,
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

  return (
    <section
      aria-label="Adversarial cross-examination"
      className="flex flex-col gap-3 rounded-2xl border p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <GavelIcon
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
          Adversarial cross-examination
        </h3>
        <Badge variant="outline">AI-generated</Badge>
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-xs text-muted-foreground">
          AI-generated adversarial review — not a decision.
        </p>
        <p className="text-[11px] text-muted-foreground">
          The Advocate and Prosecutor can cite only deterministic extracted
          facts.
        </p>
        <p className="text-[11px] text-muted-foreground">
          The human reviewer remains the decision-maker.
        </p>
      </div>

      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => void crossExamine()}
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
        <Alert variant="destructive">
          <AlertTitle>Could not cross-examine the candidate.</AlertTitle>
          <AlertDescription>
            <p>{errorMessage}</p>
            <p>The deterministic comparison above remains authoritative.</p>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-3">
        {result !== null && result.status === "valid" ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-medium text-foreground">
              <ShieldCheckIcon className="size-3.5" aria-hidden="true" />
              Validated citations
            </span>
            <span>{formatDateTime(result.generatedAt)}</span>
          </div>
        ) : null}

        <div className="grid gap-3 md:grid-cols-2">
          <ArgumentColumn
            role="Advocate"
            factsById={factsById}
            summary={
              result !== null && result.status === "valid"
                ? result.advocateSummary
                : result === null
                  ? "Run the cross-examination to generate this grounded argument."
                  : "No AI argument for this role."
            }
            factIds={
              result !== null && result.status === "valid"
                ? result.advocateFactIds
                : []
            }
            tone="supporting"
          />
          <ArgumentColumn
            role="Prosecutor"
            factsById={factsById}
            summary={
              result !== null && result.status === "valid"
                ? result.prosecutorSummary
                : result === null
                  ? "Run the cross-examination to generate this grounded argument."
                  : "No AI argument for this role."
            }
            factIds={
              result !== null && result.status === "valid"
                ? result.prosecutorFactIds
                : []
            }
            tone="adversarial"
          />
        </div>

        {result !== null && result.status === "valid" ? (
          <p className="font-mono text-[10px] text-muted-foreground">
            {result.modelId} · {result.promptVersion} · schema{" "}
            {result.schemaVersion}
          </p>
        ) : null}
      </div>

      {result !== null && result.status === "rejected" ? (
        <Alert variant="destructive">
          <AlertTitle>Argument rejected</AlertTitle>
          <AlertDescription>
            <p>No AI argument displayed.</p>
            {result.reason !== null ? (
              <p className="font-mono text-[11px]">{result.reason}</p>
            ) : null}
            <p>
              The AI argument failed grounding validation. The deterministic
              comparison remains authoritative.
            </p>
          </AlertDescription>
        </Alert>
      ) : null}

      {result !== null && result.status === "not_generated" ? (
        <Alert>
          <AlertTitle>No cross-examination generated</AlertTitle>
          <AlertDescription>
            <p>No AI argument displayed.</p>
            {result.reason !== null ? (
              <p className="font-mono text-[11px]">{result.reason}</p>
            ) : null}
            <p>The deterministic comparison remains authoritative.</p>
          </AlertDescription>
        </Alert>
      ) : null}
    </section>
  )
}
