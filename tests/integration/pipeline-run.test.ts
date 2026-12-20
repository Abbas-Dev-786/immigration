import { describe, expect, it } from "vitest"

import type { AppendCaseEventInput } from "@/lib/audit"
import { AppError, isAppError } from "@/lib/errors"
import type { ExtractionResult } from "@/lib/inference/extract"
import type { RunStreamEvent } from "@/lib/pipeline/events"
import { runProcessing, type PipelineDeps } from "@/lib/pipeline/run"
import type { PipelineStore } from "@/lib/pipeline/store"
import type {
  CaseStatus,
  DocumentRow,
  DocumentUpdate,
  ProcessingRunInsert,
  ProcessingRunRow,
  ProcessingRunUpdate,
} from "@/lib/supabase/database.types"

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function makeDocument(
  index: number,
  overrides: Partial<DocumentRow> = {}
): DocumentRow {
  const timestamp = new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString()
  return {
    id: `doc-${String(index)}`,
    case_id: "case-1",
    filename: `D${String(index)}.txt`,
    mime_type: "text/plain",
    storage_path: `owner/case-1/doc-${String(index)}.txt`,
    file_sha256: `sha-${String(index)}`,
    page_count: 1,
    status: "queued",
    error_code: null,
    error_message: null,
    extraction_run_id: null,
    checklist_item_id: null,
    upload_source: "consultant",
    created_at: timestamp,
    updated_at: timestamp,
    ...overrides,
  }
}

class InMemoryPipelineStore implements PipelineStore {
  readonly documents: DocumentRow[]
  readonly runs: ProcessingRunRow[] = []
  readonly events: AppendCaseEventInput[] = []
  readonly caseStatuses: CaseStatus[] = []
  private runCounter = 0

  constructor(documents: readonly DocumentRow[]) {
    this.documents = documents.map((document) => ({ ...document }))
  }

  async listDocuments(caseId: string): Promise<DocumentRow[]> {
    void caseId
    return this.documents.map((document) => ({ ...document }))
  }

  async createRun(input: ProcessingRunInsert): Promise<ProcessingRunRow> {
    this.runCounter += 1
    const run: ProcessingRunRow = {
      id: `run-${String(this.runCounter)}`,
      case_id: input.case_id,
      model_id: input.model_id,
      prompt_version: input.prompt_version,
      schema_version: input.schema_version,
      normalization_version: input.normalization_version,
      ranking_version: input.ranking_version,
      concurrency_limit: input.concurrency_limit,
      mode: input.mode ?? "concurrent",
      status: input.status ?? "running",
      started_at: input.started_at ?? null,
      completed_at: input.completed_at ?? null,
      duration_ms: input.duration_ms ?? null,
      metadata: input.metadata ?? {},
      created_at: new Date().toISOString(),
    }
    this.runs.push(run)
    return run
  }

  async updateRun(runId: string, patch: ProcessingRunUpdate): Promise<void> {
    const index = this.runs.findIndex((run) => run.id === runId)
    const current = this.runs[index]
    if (index >= 0 && current !== undefined) {
      this.runs[index] = { ...current, ...patch } as ProcessingRunRow
    }
  }

  async updateDocument(
    documentId: string,
    patch: DocumentUpdate
  ): Promise<void> {
    const index = this.documents.findIndex(
      (document) => document.id === documentId
    )
    const current = this.documents[index]
    if (index >= 0 && current !== undefined) {
      this.documents[index] = { ...current, ...patch } as DocumentRow
    }
  }

  async updateCaseStatus(caseId: string, status: CaseStatus): Promise<void> {
    void caseId
    this.caseStatuses.push(status)
  }

  async appendEvent(input: AppendCaseEventInput): Promise<void> {
    this.events.push(input)
  }
}

function fakeExtraction(documentId: string): ExtractionResult {
  return {
    extraction: {
      documentId,
      modelId: "test-model",
      mentions: [
        {
          mentionKey: "p1",
          roleInDocument: null,
          displayName: "Test Person",
          extractionStatus: "complete",
          facts: [],
        },
      ],
    },
    meta: {
      durationMs: 1,
      attempts: 1,
      usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
      finishReason: "stop",
      providerRequestId: "req_test",
    },
  }
}

function fakeExtractionFor(prepared: {
  readonly documentId: string
}): Promise<ExtractionResult> {
  return Promise.resolve(fakeExtraction(prepared.documentId))
}

function makeDeps(
  store: InMemoryPipelineStore,
  overrides: Partial<PipelineDeps> = {}
): PipelineDeps {
  return {
    store,
    downloadDocument: async () =>
      new TextEncoder().encode("synthetic document"),
    prepareDocumentInput: async (document) => ({
      documentId: document.id,
      filename: document.filename,
      pageCount: 1,
      pages: [{ page: 1, kind: "text", text: "synthetic document" }],
      totalChars: 18,
    }),
    extractDocument: fakeExtractionFor,
    persistExtraction: async (params) => ({
      mentionCount: params.extraction.mentions.length,
      factCount: 0,
    }),
    runReconciliation: async () => ({ candidates: 28, conflicts: 10 }),
    runExplanations: async () => ({ explanationsValid: 20 }),
    ...overrides,
  }
}

describe("runProcessing", () => {
  it("processes documents concurrently with the bounded worker limit", async () => {
    const store = new InMemoryPipelineStore(
      Array.from({ length: 8 }, (_, index) => makeDocument(index + 1))
    )
    const events: RunStreamEvent[] = []
    let inFlight = 0
    let maxInFlight = 0

    const deps = makeDeps(store, {
      extractDocument: async (prepared) => {
        inFlight += 1
        maxInFlight = Math.max(maxInFlight, inFlight)
        await delay(10)
        inFlight -= 1
        return fakeExtraction(prepared.documentId)
      },
    })

    const outcome = await runProcessing({
      caseId: "case-1",
      userId: "user-1",
      mode: "concurrent",
      emit: (event) => events.push(event),
      deps,
    })

    expect(maxInFlight).toBe(4)
    expect(outcome.status).toBe("completed")
    expect(outcome.documentsCompleted).toBe(8)
    expect(outcome.documentsFailed).toBe(0)
    expect(outcome.candidates).toBe(28)
    expect(outcome.conflicts).toBe(10)
    expect(outcome.explanationsValid).toBe(20)

    const run = store.runs[0]
    expect(run?.status).toBe("completed")
    expect(run?.mode).toBe("concurrent")
    expect(run?.concurrency_limit).toBe(4)
    expect(run?.duration_ms).not.toBeNull()
    expect(store.caseStatuses).toEqual(["processing", "review"])

    expect(events[0]?.type).toBe("run_started")
    expect(events.at(-1)?.type).toBe("run_completed")
    expect(
      events.filter((event) => event.type === "document_completed")
    ).toHaveLength(8)

    const metadata = run?.metadata as {
      usage: { totalTokens: number }
      perDocument: unknown[]
      counts: { documentsCompleted: number; skipped: number }
    }
    expect(metadata.usage.totalTokens).toBe(120)
    expect(metadata.perDocument).toHaveLength(8)
    expect(metadata.counts).toMatchObject({ documentsCompleted: 8, skipped: 0 })

    expect(store.events.map((event) => event.eventType)).toEqual(
      expect.arrayContaining(["run_started", "run_completed"])
    )
  })

  it("uses a single worker in sequential mode", async () => {
    const store = new InMemoryPipelineStore([
      makeDocument(1),
      makeDocument(2),
      makeDocument(3),
    ])
    let inFlight = 0
    let maxInFlight = 0

    const deps = makeDeps(store, {
      extractDocument: async (prepared) => {
        inFlight += 1
        maxInFlight = Math.max(maxInFlight, inFlight)
        await delay(5)
        inFlight -= 1
        return fakeExtraction(prepared.documentId)
      },
    })

    const outcome = await runProcessing({
      caseId: "case-1",
      userId: "user-1",
      mode: "sequential",
      deps,
    })

    expect(maxInFlight).toBe(1)
    expect(outcome.status).toBe("completed")
    expect(store.runs[0]?.concurrency_limit).toBe(1)
  })

  it("isolates a failing document: run becomes partial, others complete", async () => {
    const store = new InMemoryPipelineStore(
      Array.from({ length: 4 }, (_, index) => makeDocument(index + 1))
    )
    const events: RunStreamEvent[] = []

    const deps = makeDeps(store, {
      extractDocument: async (prepared) => {
        if (prepared.documentId === "doc-2") {
          throw new AppError("MODEL_TIMEOUT")
        }
        return fakeExtraction(prepared.documentId)
      },
    })

    const outcome = await runProcessing({
      caseId: "case-1",
      userId: "user-1",
      mode: "concurrent",
      emit: (event) => events.push(event),
      deps,
    })

    expect(outcome.status).toBe("partial")
    expect(outcome.documentsCompleted).toBe(3)
    expect(outcome.documentsFailed).toBe(1)

    const failedDocument = store.documents.find(
      (document) => document.id === "doc-2"
    )
    expect(failedDocument?.status).toBe("failed")
    expect(failedDocument?.error_code).toBe("MODEL_TIMEOUT")

    const failureEvent = events.find(
      (event) => event.type === "document_failed"
    )
    expect(failureEvent).toMatchObject({
      type: "document_failed",
      documentId: "doc-2",
      errorCode: "MODEL_TIMEOUT",
      retryable: true,
    })

    expect(store.caseStatuses.at(-1)).toBe("review")
    expect(store.runs[0]?.status).toBe("partial")
  })

  it("skips already-completed documents unless forceReprocess is set", async () => {
    const store = new InMemoryPipelineStore([
      makeDocument(1, { status: "completed" }),
      makeDocument(2),
    ])
    const processedIds: string[] = []

    const deps = makeDeps(store, {
      extractDocument: async (prepared) => {
        processedIds.push(prepared.documentId)
        return fakeExtraction(prepared.documentId)
      },
    })

    const firstOutcome = await runProcessing({
      caseId: "case-1",
      userId: "user-1",
      mode: "concurrent",
      deps,
    })

    expect(processedIds).toEqual(["doc-2"])
    expect(firstOutcome.documentsCompleted).toBe(2)
    const firstMetadata = store.runs[0]?.metadata as {
      counts: { skipped: number; documentsCompleted: number }
    }
    expect(firstMetadata.counts).toMatchObject({
      skipped: 1,
      documentsCompleted: 2,
    })

    const secondOutcome = await runProcessing({
      caseId: "case-1",
      userId: "user-1",
      mode: "concurrent",
      forceReprocess: true,
      deps,
    })

    expect(processedIds).toEqual(["doc-2", "doc-1", "doc-2"])
    expect(secondOutcome.documentsCompleted).toBe(2)
  })

  it("marks the run partial when a post-extraction stage fails", async () => {
    const store = new InMemoryPipelineStore([makeDocument(1)])

    const deps = makeDeps(store, {
      runReconciliation: async () => {
        throw new AppError("DB_ERROR")
      },
    })

    const outcome = await runProcessing({
      caseId: "case-1",
      userId: "user-1",
      mode: "concurrent",
      deps,
    })

    expect(outcome.status).toBe("partial")
    const metadata = store.runs[0]?.metadata as { errors: string[] }
    expect(metadata.errors).toContain("reconcile:DB_ERROR")
  })

  it("throws NO_DOCUMENTS when the case has no documents and creates no run", async () => {
    const store = new InMemoryPipelineStore([])

    try {
      await runProcessing({
        caseId: "case-1",
        userId: "user-1",
        mode: "concurrent",
        deps: makeDeps(store),
      })
      throw new Error("Expected NO_DOCUMENTS")
    } catch (error) {
      expect(isAppError(error)).toBe(true)
      expect((error as AppError).code).toBe("NO_DOCUMENTS")
    }

    expect(store.runs).toHaveLength(0)
  })
})
