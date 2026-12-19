"use client";

/**
 * Client-side workspace rail: owns or receives the run hook so the analysis
 * controls and the document list share live per-document statuses during a run.
 */

import { useMemo, useState } from "react";

import { DocumentRail } from "@/components/workspace/document-rail";
import { ProcessControls } from "@/components/workspace/process-controls";
import {
  useProcessRun,
  type ProcessRunState,
} from "@/hooks/use-process-run";
import type { DocumentRow } from "@/lib/types";

export interface CaseWorkspacePanelProps {
  readonly caseId: string;
  readonly documents: readonly DocumentRow[];
  readonly runState?: ProcessRunState;
  readonly forceReprocess?: boolean;
  readonly onForceReprocessChange?: (checked: boolean) => void;
  readonly showRunButton?: boolean;
}

function CaseWorkspacePanelContent({
  caseId,
  documents,
  runState,
  forceReprocess,
  onForceReprocessChange,
  showRunButton,
}: CaseWorkspacePanelProps & { readonly runState: ProcessRunState }) {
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
      <ProcessControls
        runState={runState}
        documentCount={documents.length}
        forceReprocess={forceReprocess}
        onForceReprocessChange={onForceReprocessChange}
        showRunButton={showRunButton}
      />
      <DocumentRail caseId={caseId} documents={effectiveDocuments} />
    </div>
  );
}

function CaseWorkspacePanelWithRun({
  caseId,
  documents,
  showRunButton,
}: Pick<CaseWorkspacePanelProps, "caseId" | "documents" | "showRunButton">) {
  const runState = useProcessRun(caseId);
  const [forceReprocess, setForceReprocess] = useState(false);

  return (
    <CaseWorkspacePanelContent
      caseId={caseId}
      documents={documents}
      runState={runState}
      forceReprocess={forceReprocess}
      onForceReprocessChange={setForceReprocess}
      showRunButton={showRunButton}
    />
  );
}

export function CaseWorkspacePanel(props: CaseWorkspacePanelProps) {
  if (props.runState === undefined) {
    return (
      <CaseWorkspacePanelWithRun
        caseId={props.caseId}
        documents={props.documents}
        showRunButton={props.showRunButton}
      />
    );
  }

  return <CaseWorkspacePanelContent {...props} runState={props.runState} />;
}
