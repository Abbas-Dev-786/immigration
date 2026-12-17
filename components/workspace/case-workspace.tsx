"use client";

/**
 * Case workspace orchestrator: left rail (analysis controls, documents, run
 * history), centre tabs (evidence graph / candidates table / audit timeline)
 * and the right candidate detail panel. Selection state lives here so a graph
 * edge click or a table row opens the same evidence panel.
 */

import Link from "next/link";
import { useState } from "react";
import { FileDownIcon, ListIcon, NetworkIcon, ScrollTextIcon } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AuditTimeline } from "@/components/workspace/audit-timeline";
import { CandidateDetail } from "@/components/workspace/candidate-detail";
import { CandidateTable } from "@/components/workspace/candidate-table";
import { CaseWorkspacePanel } from "@/components/workspace/case-workspace-panel";
import { EvidenceGraph } from "@/components/workspace/evidence-graph";
import { RunHistory } from "@/components/workspace/run-history";
import type {
  AuditEventItem,
  CandidateWithEvidence,
  DocumentRow,
  MentionWithFacts,
  ProcessingRunRow,
} from "@/lib/types";

type WorkspaceTab = "graph" | "candidates" | "audit";

export interface CaseWorkspaceProps {
  readonly caseId: string;
  readonly documents: readonly DocumentRow[];
  readonly mentions: readonly MentionWithFacts[];
  readonly candidates: readonly CandidateWithEvidence[];
  readonly runs: readonly ProcessingRunRow[];
  readonly auditEvents: readonly AuditEventItem[];
}

export function CaseWorkspace({
  caseId,
  documents,
  mentions,
  candidates,
  runs,
  auditEvents,
}: CaseWorkspaceProps) {
  const [tab, setTab] = useState<WorkspaceTab>("graph");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);

  const selectedCandidate =
    candidates.find((candidate) => candidate.id === selectedCandidateId) ?? null;

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)_400px]">
      <div className="flex flex-col gap-4">
        <Link
          href={`/api/cases/${caseId}/proof-pack?format=md`}
          prefetch={false}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <FileDownIcon aria-hidden="true" />
          Export proof pack
        </Link>
        <CaseWorkspacePanel caseId={caseId} documents={documents} />
        <RunHistory runs={runs} />
      </div>

      <div className="min-w-0">
        <Tabs
          value={tab}
          onValueChange={(value) => {
            if (value === "graph" || value === "candidates" || value === "audit") {
              setTab(value);
            }
          }}
        >
          <TabsList>
            <TabsTrigger value="graph">
              <NetworkIcon aria-hidden="true" />
              Evidence graph
            </TabsTrigger>
            <TabsTrigger value="candidates">
              <ListIcon aria-hidden="true" />
              Candidates ({candidates.length})
            </TabsTrigger>
            <TabsTrigger value="audit">
              <ScrollTextIcon aria-hidden="true" />
              Audit timeline
            </TabsTrigger>
          </TabsList>

          <TabsContent value="graph" className="pt-2">
            <EvidenceGraph
              documents={documents}
              mentions={mentions}
              candidates={candidates}
              selectedCandidateId={selectedCandidateId}
              onSelectCandidate={setSelectedCandidateId}
            />
          </TabsContent>

          <TabsContent value="candidates" className="pt-2">
            <CandidateTable
              candidates={candidates}
              selectedCandidateId={selectedCandidateId}
              onSelectCandidate={setSelectedCandidateId}
            />
          </TabsContent>

          <TabsContent value="audit" className="pt-2">
            <AuditTimeline events={auditEvents} candidates={candidates} />
          </TabsContent>
        </Tabs>
      </div>

      <div className="min-w-0">
        <CandidateDetail candidate={selectedCandidate} />
      </div>
    </div>
  );
}
