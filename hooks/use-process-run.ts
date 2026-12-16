"use client";

/**
 * Client hook that starts an analysis run and consumes its Server-Sent Events
 * progress stream, exposing live per-document statuses and the run summary.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { readApiError } from "@/lib/api-client";
import {
  parseRunStreamEvent,
  type RunStreamEvent,
  type TerminalRunStatus,
} from "@/lib/pipeline/events";
import { parseSseBuffer } from "@/lib/sse";
import type { DocumentStatus, RunMode } from "@/lib/supabase/database.types";

export interface DocumentLiveStatus {
  readonly status: DocumentStatus;
  readonly errorMessage: string | null;
}

export interface RunSummary {
  readonly runId: string;
  readonly status: TerminalRunStatus;
  readonly durationMs: number;
  readonly documentsCompleted: number;
  readonly documentsFailed: number;
  readonly candidates: number;
  readonly conflicts: number;
  readonly explanationsValid: number;
}

export interface StartRunOptions {
  /** Re-extract documents that are already `completed` (default: skip them). */
  readonly forceReprocess?: boolean;
}

export interface ProcessRunState {
  readonly isRunning: boolean;
  readonly mode: RunMode;
  readonly documentStatuses: Readonly<Record<string, DocumentLiveStatus>>;
  readonly summary: RunSummary | null;
  readonly errorMessage: string | null;
  readonly setMode: (mode: RunMode) => void;
  readonly startRun: (options?: StartRunOptions) => Promise<void>;
}

export function useProcessRun(caseId: string): ProcessRunState {
  const router = useRouter();
  const [isRunning, setIsRunning] = useState(false);
  const [mode, setModeState] = useState<RunMode>("concurrent");
  const [documentStatuses, setDocumentStatuses] = useState<Record<string, DocumentLiveStatus>>(
    {},
  );
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      abortControllerRef.current?.abort();
    },
    [],
  );

  const setMode = useCallback((nextMode: RunMode) => {
    setModeState(nextMode);
  }, []);

  const applyEvent = useCallback((event: RunStreamEvent) => {
    switch (event.type) {
      case "document_started":
        setDocumentStatuses((previous) => ({
          ...previous,
          [event.documentId]: { status: "processing", errorMessage: null },
        }));
        break;
      case "document_completed":
        setDocumentStatuses((previous) => ({
          ...previous,
          [event.documentId]: { status: "completed", errorMessage: null },
        }));
        break;
      case "document_failed":
        setDocumentStatuses((previous) => ({
          ...previous,
          [event.documentId]: { status: "failed", errorMessage: event.errorMessage },
        }));
        break;
      case "run_completed":
        setSummary({
          runId: event.runId,
          status: event.status,
          durationMs: event.durationMs,
          documentsCompleted: event.documentsCompleted,
          documentsFailed: event.documentsFailed,
          candidates: event.candidates,
          conflicts: event.conflicts,
          explanationsValid: event.explanationsValid,
        });
        break;
      case "run_error":
        setErrorMessage(event.message);
        break;
      default:
        break;
    }
  }, []);

  const startRun = useCallback(async (options?: StartRunOptions) => {
    if (isRunning) return;

    setIsRunning(true);
    setErrorMessage(null);
    setSummary(null);
    setDocumentStatuses({});

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch(`/api/cases/${caseId}/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ mode, force_reprocess: options?.forceReprocess === true }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const apiError = await readApiError(response);
        setErrorMessage(apiError.message);
        return;
      }

      if (response.body === null) {
        setErrorMessage("The server returned an empty progress stream.");
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const { events, rest } = parseSseBuffer(buffer);
        buffer = rest;

        for (const parsed of events) {
          const event = parseRunStreamEvent(parsed.data);
          if (event !== null) applyEvent(event);
        }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setErrorMessage(
        error instanceof Error ? error.message : "The analysis run was interrupted.",
      );
    } finally {
      abortControllerRef.current = null;
      setIsRunning(false);
      router.refresh();
    }
  }, [applyEvent, caseId, isRunning, mode, router]);

  return { isRunning, mode, documentStatuses, summary, errorMessage, setMode, startRun };
}
