import { HistoryIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import type { Json, ProcessingRunRow, RunStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const RUN_STATUS_CLASSES: Readonly<Record<RunStatus, string>> = {
  queued: "border-border bg-muted text-muted-foreground",
  running: "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-950/40 dark:text-blue-200",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-200",
  partial: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100",
  failed: "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200",
};

function runCounts(metadata: Json): { readonly completed: number | null; readonly failed: number | null } {
  if (typeof metadata !== "object" || metadata === null || Array.isArray(metadata)) {
    return { completed: null, failed: null };
  }
  const counts = (metadata as { counts?: unknown }).counts;
  if (typeof counts !== "object" || counts === null || Array.isArray(counts)) {
    return { completed: null, failed: null };
  }
  const record = counts as { documentsCompleted?: unknown; documentsFailed?: unknown };
  return {
    completed: typeof record.documentsCompleted === "number" ? record.documentsCompleted : null,
    failed: typeof record.documentsFailed === "number" ? record.documentsFailed : null,
  };
}

function modelShortName(modelId: string): string {
  const parts = modelId.split("/");
  return parts[parts.length - 1] ?? modelId;
}

export interface RunHistoryProps {
  readonly runs: readonly ProcessingRunRow[];
}

export function RunHistory({ runs }: RunHistoryProps) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <HistoryIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          Run history
        </CardTitle>
        <CardDescription>
          Model, mode and observed duration for every analysis run (concurrent vs sequential).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {runs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No analysis runs yet.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {runs.map((run) => {
              const counts = runCounts(run.metadata);
              return (
                <li key={run.id} className="flex flex-col gap-1 rounded-2xl border p-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline">
                      {run.mode === "concurrent"
                        ? `Concurrent ×${run.concurrency_limit}`
                        : "Sequential"}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={cn(RUN_STATUS_CLASSES[run.status])}
                    >
                      {run.status}
                    </Badge>
                    <span className="ml-auto font-mono">
                      {run.duration_ms !== null ? `${(run.duration_ms / 1000).toFixed(1)} s` : "—"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                    <span>
                      {counts.completed !== null && counts.failed !== null
                        ? `${counts.completed} completed · ${counts.failed} failed`
                        : "—"}
                    </span>
                    <span>{formatDateTime(run.created_at)}</span>
                  </div>
                  <span className="truncate font-mono text-[10px] text-muted-foreground">
                    {modelShortName(run.model_id)} · {run.prompt_version} · {run.ranking_version}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
