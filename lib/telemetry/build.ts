import type {
  AiTelemetry,
  AiTelemetryGuardrail,
  AiTelemetryInput,
  AiTelemetryRunSummary,
  AiTelemetryTokenTotals,
} from "./types"

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function integerOrZero(value: unknown): number {
  const parsed = numberOrNull(value)
  return parsed === null ? 0 : Math.max(0, Math.round(parsed))
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((entry): entry is string => typeof entry === "string")
}

function parseRun(run: AiTelemetryInput["runs"][number]): {
  readonly summary: AiTelemetryRunSummary
  readonly usage: AiTelemetryTokenTotals | null
} {
  const metadata = asRecord(run.metadata) ?? {}
  const usageRecord = asRecord(metadata.usage)
  const usage =
    usageRecord === null
      ? null
      : {
          promptTokens: integerOrZero(usageRecord.promptTokens),
          completionTokens: integerOrZero(usageRecord.completionTokens),
          totalTokens: integerOrZero(usageRecord.totalTokens),
        }
  const perDocument = Array.isArray(metadata.perDocument)
    ? metadata.perDocument.map(asRecord).filter((entry): entry is Record<string, unknown> => entry !== null)
    : []
  const attempts = perDocument.map((entry) => integerOrZero(entry.attempts))
  const totalAttempts = attempts.reduce((total, value) => total + value, 0)
  const retryCount = attempts.reduce(
    (total, value) => total + Math.max(0, value - 1),
    0
  )
  const counts = asRecord(metadata.counts) ?? {}
  const errors = stringArray(metadata.errors)

  return {
    summary: {
      id: run.id,
      modelId: run.model_id,
      mode: run.mode,
      status: run.status,
      concurrencyLimit: run.concurrency_limit,
      promptVersion: run.prompt_version,
      schemaVersion: run.schema_version,
      durationMs: run.duration_ms,
      createdAt: run.created_at,
      startedAt: run.started_at,
      completedAt: run.completed_at,
      documentAttempts: totalAttempts,
      retryCount,
      tokenTotal: usage?.totalTokens ?? null,
      documentsCompleted: integerOrZero(counts.documentsCompleted),
      documentsFailed: integerOrZero(counts.documentsFailed),
      conflicts: integerOrZero(counts.conflicts),
      pipelineErrors: errors,
    },
    usage,
  }
}

function aggregateTokens(
  usages: readonly (AiTelemetryTokenTotals | null)[]
): AiTelemetryTokenTotals | null {
  let seen = false
  let promptTokens = 0
  let completionTokens = 0
  let totalTokens = 0
  for (const usage of usages) {
    if (usage === null) continue
    seen = true
    promptTokens += usage.promptTokens
    completionTokens += usage.completionTokens
    totalTokens += usage.totalTokens
  }
  return seen ? { promptTokens, completionTokens, totalTokens } : null
}

function buildGuardrails(
  configuredModelId: string,
  observedModelIds: readonly string[]
): AiTelemetryGuardrail[] {
  const modelAligned =
    observedModelIds.length === 0 ||
    observedModelIds.every((modelId) => modelId === configuredModelId)
  return [
    {
      id: "pinned_model",
      label: "Pinned model",
      detail: modelAligned
        ? configuredModelId
        : `Observed ${observedModelIds.join(", ")} — verify before relying on results`,
      status: modelAligned ? "active" : "review",
    },
    {
      id: "structured_outputs",
      label: "Structured outputs",
      detail: "Every AI task requests strict JSON Schema output",
      status: "active",
    },
    {
      id: "citation_validation",
      label: "Citation validation",
      detail: "Unsupported source IDs are rejected or corrected once",
      status: "active",
    },
    {
      id: "human_review",
      label: "Human decision layer",
      detail: "No AI output decides eligibility, approval, or legal advice",
      status: "active",
    },
    {
      id: "append_only_audit",
      label: "Append-only AI audit",
      detail: "Artifacts retain model, prompt, schema, duration, and usage",
      status: "active",
    },
  ]
}

export function buildAiTelemetry(input: AiTelemetryInput): AiTelemetry {
  const sortedRuns = [...input.runs].sort((a, b) =>
    a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0
  )
  const parsedRuns = sortedRuns.map(parseRun)
  const runSummaries = parsedRuns.map((entry) => entry.summary)
  const usageTotals = aggregateTokens(parsedRuns.map((entry) => entry.usage))

  const observedModelIds = [
    ...new Set([
      ...runSummaries.map((run) => run.modelId),
      ...input.artifacts.caseQuestions.map((row) => row.model_id),
      ...input.artifacts.followUpRounds.map((row) => row.model_id),
      ...input.artifacts.redTeamReviews.map((row) => row.model_id),
    ]),
  ]
  const durations = runSummaries
    .map((run) => run.durationMs)
    .filter((value): value is number => value !== null)
  const latestRun = runSummaries[0] ?? null

  const openFindings = input.qaFindings.filter(
    (finding) => finding.status === "open"
  )
  const intakeSession = input.intake.session

  const eventTypeCounts = new Map<string, number>()
  for (const event of input.events) {
    eventTypeCounts.set(
      event.eventType,
      (eventTypeCounts.get(event.eventType) ?? 0) + 1
    )
  }

  return {
    configuredModelId: input.configuredModelId,
    observedModelIds,
    latestRun,
    runCounts: {
      total: runSummaries.length,
      completed: runSummaries.filter((run) => run.status === "completed").length,
      partial: runSummaries.filter((run) => run.status === "partial").length,
      failed: runSummaries.filter((run) => run.status === "failed").length,
      running: runSummaries.filter((run) => run.status === "running").length,
    },
    tokens: usageTotals,
    totalAttempts: runSummaries.reduce(
      (total, run) => total + run.documentAttempts,
      0
    ),
    retryCount: runSummaries.reduce(
      (total, run) => total + run.retryCount,
      0
    ),
    averageDurationMs:
      durations.length === 0
        ? null
        : Math.round(
            durations.reduce((total, value) => total + value, 0) /
              durations.length
          ),
    concurrency:
      latestRun === null
        ? null
        : {
            limit: latestRun.concurrencyLimit,
            mode: latestRun.mode,
          },
    qa: {
      total: input.qaFindings.length,
      open: openFindings.length,
      resolved: input.qaFindings.filter(
        (finding) => finding.status === "resolved"
      ).length,
      dismissed: input.qaFindings.filter(
        (finding) => finding.status === "dismissed"
      ).length,
      criticalOpen: openFindings.filter(
        (finding) => finding.severity === "critical"
      ).length,
    },
    intake: {
      status:
        intakeSession === null ? "not_started" : intakeSession.summary_status,
      reason: intakeSession?.summary_reason ?? null,
      answerCount: input.intake.answerCount,
      citedQuestionCount: intakeSession?.summary_cited_keys.length ?? 0,
    },
    artifacts: {
      caseQuestions: input.artifacts.caseQuestions.length,
      caseQuestionsAnswered: input.artifacts.caseQuestions.filter(
        (row) => row.status === "answered"
      ).length,
      caseQuestionsInsufficient: input.artifacts.caseQuestions.filter(
        (row) => row.status === "insufficient_evidence"
      ).length,
      caseQuestionsFailed: input.artifacts.caseQuestions.filter(
        (row) => row.status === "rejected" || row.status === "not_generated"
      ).length,
      followUpRounds: input.artifacts.followUpRounds.length,
      followUpRoundsValid: input.artifacts.followUpRounds.filter(
        (row) => row.status === "valid"
      ).length,
      redTeamReviews: input.artifacts.redTeamReviews.length,
      redTeamReviewsValid: input.artifacts.redTeamReviews.filter(
        (row) => row.status === "valid"
      ).length,
    },
    activity: {
      qaRuns: eventTypeCounts.get("qa_completed") ?? 0,
      intakeCompletions: eventTypeCounts.get("intake_completed") ?? 0,
      questionsAsked: eventTypeCounts.get("case_question_answered") ?? 0,
      followUpRounds: eventTypeCounts.get("intake_follow_ups_generated") ?? 0,
      redTeamReviews: eventTypeCounts.get("red_team_completed") ?? 0,
    },
    guardrails: buildGuardrails(
      input.configuredModelId,
      observedModelIds
    ),
    runs: runSummaries.slice(0, 8),
  }
}
