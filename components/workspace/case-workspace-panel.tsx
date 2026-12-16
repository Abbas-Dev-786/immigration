"use client";

/**
 * Client-side workspace rail: owns the run hook so the analysis controls and
 * the document list share live per-document statuses during a run.
 */

import { useMemo } from "react";

import { DocumentRail } from "@/components/workspace/document-rail";
import { ProcessControls } from "@/components/workspace/process-controls";
import { useProcessRun } from "@/hooks/use-process-run";
import type { DocumentRow } from "@/lib/types";

export interface CaseWorkspacePanelProps {
  readonly caseId: string;
  readonly documents: readonly DocumentRow[];
}

export function CaseWorkspacePanel({ caseId, documents }: CaseWorkspacePanelProps) {
  const runState = useProcessRun(caseId);

  const effectiveDocuments = useMemo<DocumentRow[]>(
    () =>
      documents.map((document) => {
        const live = runState.documentStatuses[document.id];
        if (live === undefined) return document;
        return { ...document, status: live.status, error_message: live.errorMessage };
      }),
    [documents, runState.documentStatuses],
  );

  return (
    <div className="flex flex-col gap-4">
      <ProcessControls runState={runState} documentCount={documents.length} />
      <DocumentRail caseId={caseId} documents={effectiveDocuments} />
    </div>
  );
}
