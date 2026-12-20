import type {
  AuditEventItem,
  CaseQuestionRow,
  IntakeFollowUpRoundRow,
  IntakeSessionRow,
  IntakeSummaryStatus,
  ProcessingRunRow,
  QaFindingRow,
  RedTeamReviewRow,
  RunMode,
} from "@/lib/types"

export interface AiTelemetryTokenTotals {
  readonly promptTokens: number
  readonly completionTokens: number
  readonly totalTokens: number
}

export interface AiTelemetryRunSummary {
  readonly id: string
  readonly modelId: string
  readonly mode: RunMode
  readonly status: ProcessingRunRow["status"]
  readonly concurrencyLimit: number
  readonly promptVersion: string
  readonly schemaVersion: string
  readonly durationMs: number | null
  readonly createdAt: string
  readonly startedAt: string | null
  readonly completedAt: string | null
  readonly documentAttempts: number
  readonly retryCount: number
  readonly tokenTotal: number | null
  readonly documentsCompleted: number
  readonly documentsFailed: number
  readonly conflicts: number
  readonly pipelineErrors: readonly string[]
}

export interface AiTelemetryGuardrail {
  readonly id: string
  readonly label: string
  readonly detail: string
  readonly status: "active" | "review"
}

export interface AiTelemetry {
  readonly configuredModelId: string
  readonly observedModelIds: readonly string[]
  readonly latestRun: AiTelemetryRunSummary | null
  readonly runCounts: {
    readonly total: number
    readonly completed: number
    readonly partial: number
    readonly failed: number
    readonly running: number
  }
  readonly tokens: AiTelemetryTokenTotals | null
  readonly totalAttempts: number
  readonly retryCount: number
  readonly averageDurationMs: number | null
  readonly concurrency: {
    readonly limit: number
    readonly mode: RunMode
  } | null
  readonly qa: {
    readonly total: number
    readonly open: number
    readonly resolved: number
    readonly dismissed: number
    readonly criticalOpen: number
  }
  readonly intake: {
    readonly status: IntakeSummaryStatus | "not_started"
    readonly reason: string | null
    readonly answerCount: number
    readonly citedQuestionCount: number
  }
  readonly artifacts: {
    readonly caseQuestions: number
    readonly caseQuestionsAnswered: number
    readonly caseQuestionsInsufficient: number
    readonly caseQuestionsFailed: number
    readonly followUpRounds: number
    readonly followUpRoundsValid: number
    readonly redTeamReviews: number
    readonly redTeamReviewsValid: number
  }
  readonly activity: {
    readonly qaRuns: number
    readonly intakeCompletions: number
    readonly questionsAsked: number
    readonly followUpRounds: number
    readonly redTeamReviews: number
  }
  readonly guardrails: readonly AiTelemetryGuardrail[]
  readonly runs: readonly AiTelemetryRunSummary[]
}

export interface AiTelemetryInput {
  readonly configuredModelId: string
  readonly runs: readonly ProcessingRunRow[]
  readonly events: readonly AuditEventItem[]
  readonly qaFindings: readonly QaFindingRow[]
  readonly intake: {
    readonly session: IntakeSessionRow | null
    readonly answerCount: number
  }
  readonly artifacts: {
    readonly caseQuestions: readonly CaseQuestionRow[]
    readonly followUpRounds: readonly IntakeFollowUpRoundRow[]
    readonly redTeamReviews: readonly RedTeamReviewRow[]
  }
}
