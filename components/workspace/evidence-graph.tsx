"use client";

/**
 * Evidence graph (React Flow): document nodes and person-mention nodes, with
 * candidate-match edges between mentions. Edges are provisional hypotheses —
 * colour encodes review status, dashed lines mark conflicting evidence, and the
 * width reflects the match ranking score (priority, not probability).
 */

import { useMemo, useState } from "react";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { Button } from "@/components/ui/button";
import { shortDocumentLabel } from "@/lib/labels";
import type {
  CandidateWithEvidence,
  DocumentRow,
  MentionWithFacts,
  ReviewStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type DocumentNodeData = {
  readonly label: string;
  readonly filename: string;
};

type MentionNodeData = {
  readonly label: string;
  readonly role: string | null;
  readonly documentLabel: string;
};

type DocumentFlowNode = Node<DocumentNodeData, "document">;
type MentionFlowNode = Node<MentionNodeData, "mention">;
type GraphNode = DocumentFlowNode | MentionFlowNode;

type CandidateEdgeData = {
  readonly candidateId: string;
  readonly score: number;
  readonly evidenceLabel: string | null;
  readonly reviewStatus: ReviewStatus;
};

type CandidateFlowEdge = Edge<CandidateEdgeData>;

function DocumentNodeView({ data }: NodeProps) {
  const nodeData = data as unknown as DocumentNodeData;
  return (
    <div className="min-w-[190px] rounded-2xl border bg-card px-3 py-2 text-foreground shadow-sm">
      <Handle type="source" position={Position.Right} className="!h-1 !w-1 !border-0 !bg-transparent" />
      <p className="text-xs font-semibold">{nodeData.label}</p>
      <p className="text-[10px] text-muted-foreground">{nodeData.filename}</p>
    </div>
  );
}

function MentionNodeView({ data }: NodeProps) {
  const nodeData = data as unknown as MentionNodeData;
  return (
    <div className="min-w-[150px] rounded-2xl border bg-card px-3 py-2 text-foreground shadow-sm">
      <Handle type="target" position={Position.Left} className="!h-1 !w-1 !border-0 !bg-transparent" />
      <Handle type="source" position={Position.Right} className="!h-1 !w-1 !border-0 !bg-transparent" />
      <p className="text-xs font-semibold">{nodeData.label}</p>
      <p className="text-[10px] text-muted-foreground">
        {nodeData.role ?? "role not stated"} · {nodeData.documentLabel}
      </p>
    </div>
  );
}

const NODE_TYPES: NodeTypes = {
  document: DocumentNodeView,
  mention: MentionNodeView,
};

const REVIEW_STATUS_COLORS: Readonly<Record<ReviewStatus, string>> = {
  needs_review: "#d97706",
  accepted_by_reviewer: "#059669",
  rejected_by_reviewer: "#dc2626",
  deferred: "#7c3aed",
};

const FILTER_OPTIONS: ReadonlyArray<{ readonly value: "all" | ReviewStatus; readonly label: string }> = [
  { value: "all", label: "All" },
  { value: "needs_review", label: "Needs review" },
  { value: "accepted_by_reviewer", label: "Accepted" },
  { value: "rejected_by_reviewer", label: "Rejected" },
  { value: "deferred", label: "Deferred" },
];

const CENTER_X = 520;
const CENTER_Y = 380;
const MENTION_RADIUS = 280;
const DOCUMENT_RADIUS = 500;

function positionOnCircle(index: number, total: number, radius: number): { x: number; y: number } {
  const angle = (2 * Math.PI * index) / Math.max(1, total) - Math.PI / 2;
  return { x: CENTER_X + radius * Math.cos(angle), y: CENTER_Y + radius * Math.sin(angle) };
}

export interface EvidenceGraphProps {
  readonly documents: readonly DocumentRow[];
  readonly mentions: readonly MentionWithFacts[];
  readonly candidates: readonly CandidateWithEvidence[];
  readonly selectedCandidateId: string | null;
  readonly onSelectCandidate: (candidateId: string) => void;
}

export function EvidenceGraph({
  documents,
  mentions,
  candidates,
  selectedCandidateId,
  onSelectCandidate,
}: EvidenceGraphProps) {
  const [filter, setFilter] = useState<"all" | ReviewStatus>("all");

  const nodes = useMemo<GraphNode[]>(() => {
    const mentionIndexByDocument = new Map<string, number>();
    mentions.forEach((mention, index) => {
      if (!mentionIndexByDocument.has(mention.documentId)) {
        mentionIndexByDocument.set(mention.documentId, index);
      }
    });

    const total = Math.max(1, mentions.length);
    const documentNodes: DocumentFlowNode[] = documents.map((document) => {
      const index = mentionIndexByDocument.get(document.id) ?? 0;
      const position = positionOnCircle(index, total, DOCUMENT_RADIUS);
      return {
        id: `doc-${document.id}`,
        type: "document",
        position: { x: position.x - 95, y: position.y - 28 },
        draggable: false,
        data: { label: shortDocumentLabel(document.filename), filename: document.filename },
      };
    });

    const mentionNodes: MentionFlowNode[] = mentions.map((mention, index) => {
      const position = positionOnCircle(index, total, MENTION_RADIUS);
      return {
        id: mention.id,
        type: "mention",
        position: { x: position.x - 80, y: position.y - 28 },
        draggable: false,
        data: {
          label: mention.displayName ?? mention.mentionKey,
          role: mention.roleInDocument,
          documentLabel: shortDocumentLabel(mention.documentFilename),
        },
      };
    });

    return [...documentNodes, ...mentionNodes];
  }, [documents, mentions]);

  const edges = useMemo<CandidateFlowEdge[]>(() => {
    const documentEdges: CandidateFlowEdge[] = mentions.map((mention) => ({
      id: `doc-link-${mention.id}`,
      source: `doc-${mention.documentId}`,
      target: mention.id,
      type: "default",
      selectable: false,
      focusable: false,
      style: { stroke: "var(--border)", strokeWidth: 1 },
    }));

    const visibleCandidates =
      filter === "all" ? candidates : candidates.filter((candidate) => candidate.reviewStatus === filter);

    const candidateEdges: CandidateFlowEdge[] = visibleCandidates.map((candidate) => {
      const color = REVIEW_STATUS_COLORS[candidate.reviewStatus];
      const isConflict = candidate.reviewLabel === "conflicting_evidence";
      const isSelected = candidate.id === selectedCandidateId;
      const strokeWidth = Math.min(4, 1.5 + candidate.rankingScore / 40);

      return {
        id: `candidate-${candidate.id}`,
        source: candidate.mentionA.id,
        target: candidate.mentionB.id,
        type: "default",
        selected: isSelected,
        zIndex: isSelected ? 20 : 5,
        data: {
          candidateId: candidate.id,
          score: candidate.rankingScore,
          evidenceLabel: candidate.reviewLabel,
          reviewStatus: candidate.reviewStatus,
        },
        style: {
          stroke: color,
          strokeWidth: isSelected ? strokeWidth + 1.2 : strokeWidth,
          strokeDasharray: isConflict ? "6 4" : undefined,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
        label: candidate.rankingScore.toFixed(0),
        labelStyle: { fill: color, fontSize: 10, fontWeight: 600 },
        labelBgStyle: { fill: "var(--card)", fillOpacity: 0.9 },
        labelBgPadding: [4, 2],
        labelBgBorderRadius: 4,
      };
    });

    return [...documentEdges, ...candidateEdges];
  }, [candidates, filter, mentions, selectedCandidateId]);

  if (mentions.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        No person mentions yet. Run analysis to extract mentions and build the evidence graph.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter candidate edges by review status">
          {FILTER_OPTIONS.map((option) => {
            const isActive = filter === option.value;
            return (
              <Button
                key={option.value}
                type="button"
                size="xs"
                variant={isActive ? "default" : "outline"}
                aria-pressed={isActive}
                onClick={() => setFilter(option.value)}
              >
                {option.label}
              </Button>
            );
          })}
        </div>
        <p className="text-[11px] text-muted-foreground">
          Edge width = match ranking score · dashed = conflicting evidence
        </p>
      </div>

      <div className="h-[560px] w-full overflow-hidden rounded-2xl border bg-card">
        <ReactFlow<GraphNode, CandidateFlowEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onEdgeClick={(_event, edge) => {
            const candidateId = edge.data?.candidateId;
            if (candidateId !== undefined) onSelectCandidate(candidateId);
          }}
          fitView
          fitViewOptions={{ padding: 0.18 }}
          minZoom={0.35}
          maxZoom={1.6}
          nodesConnectable={false}
          nodesDraggable={false}
          elementsSelectable
        >
          <Background gap={24} size={1} color="var(--border)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 rounded bg-[#d97706]" /> Needs review
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 rounded bg-[#059669]" /> Accepted
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 rounded bg-[#dc2626]" /> Rejected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 rounded bg-[#7c3aed]" /> Deferred
        </span>
        <span className={cn("inline-flex items-center gap-1.5")}>
          <span className="inline-block h-0.5 w-4 rounded border-t-2 border-dashed border-muted-foreground" />
          Conflicting evidence
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Edges are provisional hypotheses until reviewed — not verified identities. Documents are
        shown as records; mentions are people described within one record.
      </p>
    </div>
  );
}
