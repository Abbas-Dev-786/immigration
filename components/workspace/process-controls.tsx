"use client";

/**
 * Compact analysis controls: run mode, reprocessing, a live status and progress
 * line, and the last run summary. Run behavior remains unchanged.
 */

import { useState } from "react";
import {
  AlertTriangleIcon,
  CheckIcon,
  Loader2Icon,
  PlayIcon,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import type { ProcessRunState } from "@/hooks/use-process-run";
import type { RunMode } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

const MODE_OPTIONS: ReadonlyArray<{
  readonly value: RunMode;
  readonly label: string;
  readonly hint: string;
}> = [
  { value: "concurrent", label: "Concurrent", hint: "Several documents in flight" },
  {
    value: "sequential",
    label: "Sequential",
    hint: "One at a time for benchmarking",
  },
];

export interface ProcessControlsProps {
  readonly runState: ProcessRunState;
  readonly documentCount: number;
  readonly forceReprocess?: boolean;
  readonly onForceReprocessChange?: (checked: boolean) => void;
  readonly showRunButton?: boolean;
}

export function ProcessControls({
  runState,
  documentCount,
  forceReprocess: controlledForceReprocess,
  onForceReprocessChange,
  showRunButton = true,
}: ProcessControlsProps) {
  const { isRunning, mode, setMode, startRun, summary, errorMessage, documentStatuses } =
    runState;
  const [localForceReprocess, setLocalForceReprocess] = useState(false);
  const forceReprocess = controlledForceReprocess ?? localForceReprocess;

  function setForceReprocess(checked: boolean) {
    if (onForceReprocessChange !== undefined) {
      onForceReprocessChange(checked);
      return;
    }
    setLocalForceReprocess(checked);
  }

  const liveStatuses = Object.values(documentStatuses);
  const processingCount = liveStatuses.filter(
    (entry) => entry.status === "processing"
  ).length;
  const completedCount = liveStatuses.filter(
    (entry) => entry.status === "completed"
  ).length;
  const failedCount = liveStatuses.filter((entry) => entry.status === "failed").length;
  const finishedCount = completedCount + failedCount;

  const canRun = !isRunning && documentCount > 0;

  let statusMessage: string;
  if (isRunning) {
    if (processingCount > 0) {
      statusMessage = `Processing active documents: ${processingCount} in flight, ${finishedCount} finished.`;
    } else if (finishedCount > 0) {
      statusMessage = `Analysis finishing: ${finishedCount} finished.`;
    } else {
      statusMessage = "Analysis is starting.";
    }
  } else if (summary !== null) {
    statusMessage =
      `Last run ${summary.status} in ${(summary.durationMs / 1000).toFixed(1)} s — ` +
      `${summary.documentsCompleted} completed, ${summary.documentsFailed} failed.`;
  } else if (documentCount === 0) {
    statusMessage = "Add at least one document before running analysis.";
  } else {
    statusMessage = `${documentCount} ${
      documentCount === 1 ? "document" : "documents"
    } ready to run.`;
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-base">Analysis</CardTitle>
        <CardDescription>
          Extraction support with the pinned open-weight model. A failed document
          does not abort the others; the human reviewer remains the decision-maker.
        </CardDescription>
        <CardAction>
          <span className="text-xs text-muted-foreground">
            {documentCount} {documentCount === 1 ? "document" : "documents"}
          </span>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <fieldset className="flex min-w-0 flex-col gap-1.5" disabled={isRunning}>
          <legend className="text-xs font-medium text-muted-foreground">
            Run mode
          </legend>
          <div className="grid min-w-0 gap-1 rounded-2xl border bg-muted/40 p-1 sm:grid-cols-2">
            {MODE_OPTIONS.map((option) => {
              const isActive = mode === option.value;
              return (
                <Button
                  key={option.value}
                  type="button"
                  size="sm"
                  variant={isActive ? "default" : "ghost"}
                  aria-pressed={isActive}
                  disabled={isRunning}
                  className={cn(
                    "h-auto min-w-0 justify-start whitespace-normal px-3 py-2 text-left",
                    isActive && "shadow-sm"
                  )}
                  onClick={() => setMode(option.value)}
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex items-center gap-1.5">
                      {option.label}
                      {isActive ? (
                        <CheckIcon className="size-3" aria-hidden="true" />
                      ) : null}
                    </span>
                    <span
                      className={cn(
                        "text-[10px] font-normal",
                        isActive ? "text-primary-foreground" : "text-muted-foreground"
                      )}
                    >
                      {option.hint}
                    </span>
                  </span>
                </Button>
              );
            })}
          </div>
        </fieldset>

        <div className="flex min-w-0 items-start gap-2 rounded-2xl border bg-muted/30 p-3">
          <Checkbox
            id="force-reprocess"
            checked={forceReprocess}
            onCheckedChange={(checked) => setForceReprocess(checked === true)}
            disabled={isRunning}
            aria-describedby="force-reprocess-help"
            className="mt-0.5"
          />
          <div className="min-w-0">
            <Label
              htmlFor="force-reprocess"
              id="force-reprocess-label"
              className="text-xs font-medium text-foreground"
            >
              Reprocess completed documents
            </Label>
            <p
              id="force-reprocess-help"
              className="text-xs text-muted-foreground [overflow-wrap:anywhere]"
            >
              Completed documents are skipped by default. Turn this on to re-extract
              them.
            </p>
          </div>
        </div>

        {documentCount === 0 && !isRunning ? (
          <Empty className="border p-4">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <AlertTriangleIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle className="text-sm">No documents ready</EmptyTitle>
              <EmptyDescription className="text-xs">
                Upload at least one document before running analysis.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : null}

        {showRunButton ? (
          <Button
            type="button"
            className="w-full"
            disabled={!canRun}
            onClick={() => void startRun({ forceReprocess })}
            aria-busy={isRunning}
          >
            {isRunning ? (
              <>
                <Loader2Icon className="animate-spin" aria-hidden="true" />
                Running analysis…
              </>
            ) : (
              <>
                <PlayIcon aria-hidden="true" />
                Run analysis
              </>
            )}
          </Button>
        ) : null}

        <p
          role="status"
          aria-live="polite"
          aria-label="Analysis status"
          className="min-h-5 rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground [overflow-wrap:anywhere]"
        >
          {statusMessage}
        </p>

        {isRunning && documentCount > 0 ? (
          <Progress
            value={null}
            aria-label="Analysis progress"
            aria-valuetext={`${processingCount} in flight, ${finishedCount} finished`}
          />
        ) : null}

        {errorMessage !== null ? (
          <Alert variant="destructive">
            <AlertTriangleIcon aria-hidden="true" />
            <AlertTitle>Analysis could not start</AlertTitle>
            <AlertDescription className="break-words [overflow-wrap:anywhere]">
              {errorMessage}
            </AlertDescription>
          </Alert>
        ) : null}

        {summary !== null ? (
          <section
            aria-labelledby="last-run-summary-heading"
            className="min-w-0 rounded-2xl border bg-background/60 p-3"
          >
            <h4
              id="last-run-summary-heading"
              className="text-xs font-medium text-muted-foreground"
            >
              Last run summary
            </h4>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <div className="min-w-0 rounded-xl bg-muted/40 p-2.5">
                <dt className="text-xs text-muted-foreground">Completed</dt>
                <dd className="font-semibold tabular-nums">
                  {summary.documentsCompleted}
                </dd>
              </div>
              <div className="min-w-0 rounded-xl bg-muted/40 p-2.5">
                <dt className="text-xs text-muted-foreground">Failed</dt>
                <dd className="font-semibold tabular-nums">
                  {summary.documentsFailed}
                </dd>
              </div>
              <div className="min-w-0 rounded-xl bg-muted/40 p-2.5">
                <dt className="text-xs text-muted-foreground">Candidates</dt>
                <dd className="font-semibold tabular-nums">{summary.candidates}</dd>
              </div>
              <div className="min-w-0 rounded-xl bg-muted/40 p-2.5">
                <dt className="text-xs text-muted-foreground">Conflicts</dt>
                <dd className="font-semibold tabular-nums">{summary.conflicts}</dd>
              </div>
            </dl>
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}
