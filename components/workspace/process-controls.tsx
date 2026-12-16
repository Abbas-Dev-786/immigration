"use client";

/**
 * Analysis controls: run mode toggle (concurrent vs sequential), the Run
 * analysis button, a live `aria-live` status line and the last run summary.
 */

import { useState } from "react";
import { Loader2Icon, PlayIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { ProcessRunState } from "@/hooks/use-process-run";
import type { RunMode } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

const MODE_OPTIONS: ReadonlyArray<{
  readonly value: RunMode;
  readonly label: string;
  readonly hint: string;
}> = [
  { value: "concurrent", label: "Concurrent", hint: "Several documents in flight" },
  { value: "sequential", label: "Sequential", hint: "One at a time (benchmark)" },
];

export interface ProcessControlsProps {
  readonly runState: ProcessRunState;
  readonly documentCount: number;
}

export function ProcessControls({ runState, documentCount }: ProcessControlsProps) {
  const { isRunning, mode, setMode, startRun, summary, errorMessage, documentStatuses } =
    runState;
  const [forceReprocess, setForceReprocess] = useState(false);

  const liveStatuses = Object.values(documentStatuses);
  const processingCount = liveStatuses.filter((entry) => entry.status === "processing").length;
  const completedCount = liveStatuses.filter((entry) => entry.status === "completed").length;
  const failedCount = liveStatuses.filter((entry) => entry.status === "failed").length;

  const canRun = !isRunning && documentCount > 0;

  let statusMessage: string | null = null;
  if (isRunning) {
    const finished = completedCount + failedCount;
    statusMessage =
      `Processing documents: ${finished} of ${documentCount} finished` +
      (processingCount > 0 ? `, ${processingCount} in flight.` : ".");
  } else if (summary !== null) {
    statusMessage =
      `Run ${summary.status} in ${(summary.durationMs / 1000).toFixed(1)} s — ` +
      `${summary.documentsCompleted} completed, ${summary.documentsFailed} failed.`;
  } else if (documentCount === 0) {
    statusMessage = "Add at least one document before running analysis.";
  } else {
    statusMessage = "Ready to run.";
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-base">Analysis</CardTitle>
        <CardDescription>
          Extract identity mentions and facts with the pinned open-weight model via
          Fireworks Nexus. Each document is processed independently; a failed document
          does not abort the others.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <fieldset className="flex flex-col gap-1.5" disabled={isRunning}>
          <legend className="text-xs font-medium text-muted-foreground">Run mode</legend>
          <div className="flex gap-2" role="group" aria-label="Run mode">
            {MODE_OPTIONS.map((option) => {
              const isActive = mode === option.value;
              return (
                <Button
                  key={option.value}
                  type="button"
                  size="sm"
                  variant={isActive ? "default" : "outline"}
                  aria-pressed={isActive}
                  disabled={isRunning}
                  className={cn("flex-1 flex-col py-1.5 h-auto", isActive && "shadow-sm")}
                  onClick={() => setMode(option.value)}
                >
                  <span>{option.label}</span>
                  <span
                    className={cn(
                      "text-[10px] font-normal",
                      isActive ? "text-primary-foreground/80" : "text-muted-foreground",
                    )}
                  >
                    {option.hint}
                  </span>
                </Button>
              );
            })}
          </div>
        </fieldset>

        <div className="flex items-center gap-2">
          <Checkbox
            id="force-reprocess"
            checked={forceReprocess}
            onCheckedChange={(checked) => setForceReprocess(checked === true)}
            disabled={isRunning}
          />
          <Label
            htmlFor="force-reprocess"
            className="text-xs font-normal text-muted-foreground"
          >
            Reprocess completed documents
          </Label>
        </div>

        <Button
          type="button"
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

        <p role="status" aria-live="polite" className="min-h-5 text-xs text-muted-foreground">
          {statusMessage}
        </p>

        {errorMessage !== null ? (
          <Alert variant="destructive">
            <AlertTitle>Analysis could not start</AlertTitle>
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : null}

        {summary !== null ? (
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-2xl border p-2.5">
              <dt className="text-xs text-muted-foreground">Completed</dt>
              <dd className="font-semibold">{summary.documentsCompleted}</dd>
            </div>
            <div className="rounded-2xl border p-2.5">
              <dt className="text-xs text-muted-foreground">Failed</dt>
              <dd className="font-semibold">{summary.documentsFailed}</dd>
            </div>
            <div className="rounded-2xl border p-2.5">
              <dt className="text-xs text-muted-foreground">Candidates</dt>
              <dd className="font-semibold">{summary.candidates}</dd>
            </div>
            <div className="rounded-2xl border p-2.5">
              <dt className="text-xs text-muted-foreground">Conflicts</dt>
              <dd className="font-semibold">{summary.conflicts}</dd>
            </div>
          </dl>
        ) : null}
      </CardContent>
    </Card>
  );
}
