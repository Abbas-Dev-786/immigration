/**
 * SSE progress events emitted by a processing run. Shared between the process
 * Route Handler (producer) and the `useProcessRun` client hook (consumer).
 */

import type { RunMode, RunStatus } from "@/lib/supabase/database.types";

export interface RunStartedEvent {
  readonly type: "run_started";
  readonly runId: string;
  readonly mode: RunMode;
  readonly documentCount: number;
  readonly modelId: string;
  readonly concurrencyLimit: number;
}

export interface DocumentStartedEvent {
  readonly type: "document_started";
  readonly documentId: string;
  readonly filename: string;
}

export interface DocumentCompletedEvent {
  readonly type: "document_completed";
  readonly documentId: string;
  readonly filename: string;
  readonly durationMs: number;
  readonly mentions: number;
  readonly facts: number;
}

export interface DocumentFailedEvent {
  readonly type: "document_failed";
  readonly documentId: string;
  readonly filename: string;
  readonly errorCode: string;
  readonly errorMessage: string;
  readonly retryable: boolean;
}

export interface StageEvent {
  readonly type: "stage";
  readonly stage: "reconcile" | "explain";
}

export type TerminalRunStatus = Extract<RunStatus, "completed" | "partial" | "failed">;

export interface RunCompletedEvent {
  readonly type: "run_completed";
  readonly runId: string;
  readonly status: TerminalRunStatus;
  readonly durationMs: number;
  readonly documentsCompleted: number;
  readonly documentsFailed: number;
  readonly candidates: number;
  readonly conflicts: number;
  readonly explanationsValid: number;
}

export interface RunErrorEvent {
  readonly type: "run_error";
  readonly code: string;
  readonly message: string;
}

export type RunStreamEvent =
  | RunStartedEvent
  | DocumentStartedEvent
  | DocumentCompletedEvent
  | DocumentFailedEvent
  | StageEvent
  | RunCompletedEvent
  | RunErrorEvent;

/** Serializes one event as an SSE frame. */
export function formatSseEvent(event: RunStreamEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

const RUN_EVENT_TYPES: ReadonlySet<string> = new Set<RunStreamEvent["type"]>([
  "run_started",
  "document_started",
  "document_completed",
  "document_failed",
  "stage",
  "run_completed",
  "run_error",
]);

/**
 * Lightweight runtime guard for a parsed SSE payload. Returns the event when it
 * looks like a known run event, otherwise `null`.
 */
export function parseRunStreamEvent(data: string): RunStreamEvent | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data) as unknown;
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) return null;
  const candidate = parsed as { type?: unknown };
  if (typeof candidate.type !== "string" || !RUN_EVENT_TYPES.has(candidate.type)) return null;

  return parsed as RunStreamEvent;
}
