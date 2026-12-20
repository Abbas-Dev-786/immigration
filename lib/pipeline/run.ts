/**
 * Processing-run orchestration.
 *
 * Lifecycle (see `plans/02-architecture-and-contracts.md` §8):
 *   1. load documents, create `processing_runs` row, mark case `processing`
 *   2. process documents with a bounded worker pool (sequential = 1 worker,
 *      concurrent = MAX_CONCURRENT_DOCUMENTS); persist each result as it
 *      completes and emit SSE progress events
 *   3. run deterministic reconciliation, then grounded explanations
 *   4. finalize the run (`completed` | `partial` | `failed`) and the case
 *      (`review` | `failed`), emit `run_completed`
 *
 * All I/O collaborators are injected via `PipelineDeps`, so the orchestration
 * is unit-testable with an in-memory store and fake model calls.
 */

import "server-only"

import {
  EXTRACTION_SCHEMA_VERSION,
  NORMALIZATION_VERSION,
  PROMPT_VERSION,
  RANKING_VERSION,
} from "@/lib/constants"
import { downloadDocumentObject } from "@/lib/data/storage"
import { getServerEnv } from "@/lib/env/server"
import { AppError, toAppError } from "@/lib/errors"
import { prepareDocumentInput as defaultPrepareDocumentInput } from "@/lib/ingestion/prepare"
import type { PreparedDocumentInput } from "@/lib/ingestion/types"
import {
  extractDocument as defaultExtractDocument,
  type ExtractionResult,
} from "@/lib/inference/extract"
import type { FireworksUsage } from "@/lib/inference/types"
import { runCaseQaForAdmin } from "@/lib/qa/admin-runner"
import type { QaRunSummary } from "@/lib/qa/service"
import { runReconciliation as defaultRunReconciliation } from "@/lib/reconciliation/run"
import type { AdminSupabaseClient } from "@/lib/supabase/admin"
import type {
  DocumentRow,
  Json,
  RunMode,
  RunStatus,
} from "@/lib/supabase/database.types"

import { mapWithConcurrency } from "./concurrency"
import type { RunStreamEvent } from "./events"
import { runExplanations as defaultRunExplanations } from "./explain-run"
import {
  persistExtraction as defaultPersistExtraction,
  type PersistExtractionParams,
  type PersistExtractionResult,
} from "./persist"
import { createSupabasePipelineStore, type PipelineStore } from "./store"
import type { ExplanationSummary, ReconciliationSummary } from "./summaries"

export type RunEventEmitter = (event: RunStreamEvent) => void

export interface PipelineDeps {
  readonly store: PipelineStore
  readonly downloadDocument: (storagePath: string) => Promise<Uint8Array>
  readonly prepareDocumentInput: (
    document: Pick<DocumentRow, "id" | "filename">,
    buffer: Uint8Array
  ) => Promise<PreparedDocumentInput>
  readonly extractDocument: (
    prepared: PreparedDocumentInput
  ) => Promise<ExtractionResult>
  readonly persistExtraction: (
    params: PersistExtractionParams
  ) => Promise<PersistExtractionResult>
  readonly runReconciliation: (caseId: string) => Promise<ReconciliationSummary>
  readonly runExplanations: (caseId: string) => Promise<ExplanationSummary>
  readonly runQa?: (caseId: string) => Promise<QaRunSummary>
}

/** Production wiring: real Supabase store, storage, ingestion, model and stages. */
export function createDefaultPipelineDeps(
  admin: AdminSupabaseClient
): PipelineDeps {
  return {
    store: createSupabasePipelineStore(admin),
    downloadDocument: (storagePath) =>
      downloadDocumentObject(admin, storagePath),
    prepareDocumentInput: defaultPrepareDocumentInput,
    extractDocument: defaultExtractDocument,
    persistExtraction: (params) => defaultPersistExtraction(admin, params),
    runReconciliation: (caseId) => defaultRunReconciliation(admin, caseId),
    runExplanations: (caseId) => defaultRunExplanations(admin, caseId),
    runQa: (caseId) => runCaseQaForAdmin(admin, { caseId, actorId: null }),
  }
}

export interface RunProcessingParams {
  readonly caseId: string
  readonly userId: string
  readonly mode: RunMode
  readonly forceReprocess?: boolean
  readonly emit?: RunEventEmitter
  readonly deps: PipelineDeps
}

export type TerminalRunStatus = Extract<
  RunStatus,
  "completed" | "partial" | "failed"
>

export interface RunProcessingOutcome {
  readonly runId: string
  readonly status: TerminalRunStatus
  readonly durationMs: number
  readonly documentsCompleted: number
  readonly documentsFailed: number
  readonly candidates: number
  readonly conflicts: number
  readonly explanationsValid: number
}

interface DocumentWorkResult {
  readonly documentId: string
  readonly status: "completed" | "failed"
  readonly durationMs: number
  readonly attempts: number
  readonly usage: FireworksUsage | null
  readonly errorCode: string | null
}

interface UsageTotals {
  readonly promptTokens: number
  readonly completionTokens: number
  readonly totalTokens: number
}

function aggregateUsage(
  results: readonly DocumentWorkResult[]
): UsageTotals | null {
  let seen = false
  let promptTokens = 0
  let completionTokens = 0
  let totalTokens = 0

  for (const result of results) {
    if (result.usage === null) continue
    seen = true
    promptTokens += result.usage.promptTokens ?? 0
    completionTokens += result.usage.completionTokens ?? 0
    totalTokens += result.usage.totalTokens ?? 0
  }

  return seen ? { promptTokens, completionTokens, totalTokens } : null
}

export async function runProcessing(
  params: RunProcessingParams
): Promise<RunProcessingOutcome> {
  const env = getServerEnv()
  const { store } = params.deps
  const emit: RunEventEmitter = params.emit ?? (() => undefined)
  const startedAt = Date.now()

  const documents = await store.listDocuments(params.caseId)
  if (documents.length === 0) {
    throw new AppError("NO_DOCUMENTS")
  }

  const concurrencyLimit =
    params.mode === "sequential" ? 1 : env.MAX_CONCURRENT_DOCUMENTS

  const run = await store.createRun({
    case_id: params.caseId,
    model_id: env.FIREWORKS_MODEL_ID,
    prompt_version: PROMPT_VERSION,
    schema_version: EXTRACTION_SCHEMA_VERSION,
    normalization_version: NORMALIZATION_VERSION,
    ranking_version: RANKING_VERSION,
    concurrency_limit: concurrencyLimit,
    mode: params.mode,
    status: "running",
    started_at: new Date(startedAt).toISOString(),
    metadata: {},
  })

  await store.updateCaseStatus(params.caseId, "processing")
  await store.appendEvent({
    caseId: params.caseId,
    eventType: "run_started",
    actorId: params.userId,
    payload: {
      runId: run.id,
      mode: params.mode,
      documentCount: documents.length,
      concurrencyLimit,
    },
  })

  emit({
    type: "run_started",
    runId: run.id,
    mode: params.mode,
    documentCount: documents.length,
    modelId: env.FIREWORKS_MODEL_ID,
    concurrencyLimit,
  })

  const forceReprocess = params.forceReprocess === true
  const documentsToProcess = forceReprocess
    ? documents
    : documents.filter((document) => document.status !== "completed")
  const skippedCount = documents.length - documentsToProcess.length

  const settled = await mapWithConcurrency(
    documentsToProcess,
    concurrencyLimit,
    async (document): Promise<DocumentWorkResult> => {
      const documentStartedAt = Date.now()
      emit({
        type: "document_started",
        documentId: document.id,
        filename: document.filename,
      })

      try {
        await store.updateDocument(document.id, {
          status: "processing",
          error_code: null,
          error_message: null,
        })

        const buffer = await params.deps.downloadDocument(document.storage_path)
        const prepared = await params.deps.prepareDocumentInput(
          document,
          buffer
        )
        const extractionResult = await params.deps.extractDocument(prepared)
        const persisted = await params.deps.persistExtraction({
          documentId: document.id,
          caseId: params.caseId,
          runId: run.id,
          extraction: extractionResult.extraction,
          pageCount: prepared.pageCount,
          modelId: env.FIREWORKS_MODEL_ID,
          actorId: params.userId,
        })

        const durationMs = Date.now() - documentStartedAt
        emit({
          type: "document_completed",
          documentId: document.id,
          filename: document.filename,
          durationMs,
          mentions: persisted.mentionCount,
          facts: persisted.factCount,
        })

        return {
          documentId: document.id,
          status: "completed",
          durationMs,
          attempts: extractionResult.meta.attempts,
          usage: extractionResult.meta.usage,
          errorCode: null,
        }
      } catch (error) {
        const appError = toAppError(error)
        const durationMs = Date.now() - documentStartedAt

        // Diagnostics: codes and safe messages only — never document text.
        console.error(
          "[pipeline] document failed",
          JSON.stringify({
            documentId: document.id,
            code: appError.code,
            message: appError.message,
          })
        )

        // Best-effort failure bookkeeping must never mask the original error.
        await store
          .updateDocument(document.id, {
            status: "failed",
            error_code: appError.code,
            error_message: appError.message,
            extraction_run_id: run.id,
          })
          .catch(() => undefined)
        await store
          .appendEvent({
            caseId: params.caseId,
            eventType: "document_failed",
            actorId: params.userId,
            payload: { documentId: document.id, errorCode: appError.code },
          })
          .catch(() => undefined)

        emit({
          type: "document_failed",
          documentId: document.id,
          filename: document.filename,
          errorCode: appError.code,
          errorMessage: appError.message,
          retryable: appError.retryable,
        })

        return {
          documentId: document.id,
          status: "failed",
          durationMs,
          attempts: 0,
          usage: null,
          errorCode: appError.code,
        }
      }
    }
  )

  const workResults: DocumentWorkResult[] = settled.map((entry) =>
    entry.ok
      ? entry.value
      : {
          documentId: entry.item.id,
          status: "failed",
          durationMs: 0,
          attempts: 0,
          usage: null,
          errorCode: "UNKNOWN",
        }
  )

  const newlyCompleted = workResults.filter(
    (result) => result.status === "completed"
  ).length
  const documentsFailed = workResults.filter(
    (result) => result.status === "failed"
  ).length
  const documentsCompleted = skippedCount + newlyCompleted

  const pipelineErrors: string[] = []

  emit({ type: "stage", stage: "reconcile" })
  let reconciliation: ReconciliationSummary = { candidates: 0, conflicts: 0 }
  try {
    reconciliation = await params.deps.runReconciliation(params.caseId)
  } catch (error) {
    pipelineErrors.push(`reconcile:${toAppError(error).code}`)
  }

  emit({ type: "stage", stage: "explain" })
  let explanations: ExplanationSummary = { explanationsValid: 0 }
  try {
    explanations = await params.deps.runExplanations(params.caseId)
  } catch (error) {
    pipelineErrors.push(`explain:${toAppError(error).code}`)
  }

  let qa: QaRunSummary | null = null
  if (params.deps.runQa !== undefined) {
    emit({ type: "stage", stage: "qa" })
    try {
      qa = await params.deps.runQa(params.caseId)
    } catch (error) {
      pipelineErrors.push(`qa:${toAppError(error).code}`)
    }
  }

  const durationMs = Date.now() - startedAt
  const status: TerminalRunStatus =
    documentsFailed === 0 && pipelineErrors.length === 0
      ? "completed"
      : documentsCompleted > 0
        ? "partial"
        : "failed"

  const usage = aggregateUsage(workResults)
  const metadata: Record<string, Json> = {
    usage:
      usage === null
        ? null
        : {
            promptTokens: usage.promptTokens,
            completionTokens: usage.completionTokens,
            totalTokens: usage.totalTokens,
          },
    perDocument: workResults.map((result) => ({
      documentId: result.documentId,
      status: result.status,
      durationMs: result.durationMs,
      attempts: result.attempts,
      errorCode: result.errorCode,
    })),
    counts: {
      documentsCompleted,
      documentsFailed,
      skipped: skippedCount,
      candidates: reconciliation.candidates,
      conflicts: reconciliation.conflicts,
      explanationsValid: explanations.explanationsValid,
      qaFindings: qa?.findings ?? 0,
      qaCritical: qa?.critical ?? 0,
    },
    errors: pipelineErrors,
  }

  await store.updateRun(run.id, {
    status,
    completed_at: new Date(startedAt + durationMs).toISOString(),
    duration_ms: durationMs,
    metadata,
  })
  await store.updateCaseStatus(
    params.caseId,
    documentsCompleted > 0 ? "review" : "failed"
  )
  await store.appendEvent({
    caseId: params.caseId,
    eventType: "run_completed",
    actorId: params.userId,
    payload: {
      runId: run.id,
      status,
      durationMs,
      documentsCompleted,
      documentsFailed,
    },
  })

  emit({
    type: "run_completed",
    runId: run.id,
    status,
    durationMs,
    documentsCompleted,
    documentsFailed,
    candidates: reconciliation.candidates,
    conflicts: reconciliation.conflicts,
    explanationsValid: explanations.explanationsValid,
  })

  return {
    runId: run.id,
    status,
    durationMs,
    documentsCompleted,
    documentsFailed,
    candidates: reconciliation.candidates,
    conflicts: reconciliation.conflicts,
    explanationsValid: explanations.explanationsValid,
  }
}
