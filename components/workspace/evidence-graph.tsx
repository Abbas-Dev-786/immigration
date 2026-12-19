"use client";

/**
 * Evidence graph (React Flow): document nodes and person-mention nodes, with
 * candidate-match edges between mentions. Edges are provisional hypotheses —
 * colour encodes review status, dashed lines mark conflicting evidence, and the
 * width reflects the match ranking score (priority, not probability).
 */

import { useId, useMemo, useState } from "react";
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

import { FilterIcon, InfoIcon, NetworkIcon } from "lucide-react";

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
  readonly isSelected: boolean;
  readonly fullLabel: string;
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

function NodeValueDisclosure({
  value,
  triggerLabel,
  disclosureLabel,
}: {
  readonly value: string;
  readonly triggerLabel: string;
  readonly disclosureLabel: string;
}) {
  const disclosureId = useId();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <span className="relative inline-flex shrink-0 items-center">
      <button
        type="button"
        className="nodrag nopan inline-flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label={triggerLabel}
        aria-expanded={isOpen}
        aria-controls={isOpen ? disclosureId : undefined}
        aria-describedby={isOpen ? disclosureId : undefined}
        onClick={(event) => {
          event.stopPropagation();
          setIsOpen((open) => !open);
        }}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <InfoIcon className="size-3" aria-hidden="true" />
      </button>
      {isOpen ? (
        <span
          id={disclosureId}
          role="note"
          aria-label={disclosureLabel}
          className="nodrag nopan absolute right-0 top-full z-50 mt-1 w-[220px] max-w-[min(220px,calc(100vw-2rem))] rounded-xl border bg-popover px-2.5 py-2 text-[11px] leading-relaxed text-popover-foreground shadow-md [overflow-wrap:anywhere]"
        >
          {value}
        </span>
      ) : null}
    </span>
  );
}

function DocumentNodeView({ data }: NodeProps) {
  const nodeData = data as unknown as DocumentNodeData;
  return (
    <div
      title={nodeData.filename}
      className="w-[200px] max-w-[200px] rounded-2xl border bg-card px-3 py-2 text-foreground shadow-sm"
    >
      <Handle type="source" position={Position.Right} className="!h-1 !w-1 !border-0 !bg-transparent" />
      <p className="truncate text-xs font-semibold">{nodeData.label}</p>
      <div className="flex min-w-0 items-center gap-1">
        <p className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
          {nodeData.filename}
        </p>
        <NodeValueDisclosure
          value={nodeData.filename}
          triggerLabel={`Show full document filename: ${nodeData.label}`}
          disclosureLabel={`Full document filename: ${nodeData.label}`}
        />
      </div>
    </div>
  );
}

function MentionNodeView({ data }: NodeProps) {
  const nodeData = data as unknown as MentionNodeData;
  const isSelected = nodeData.isSelected === true;

  return (
    <div
      title={nodeData.fullLabel}
      data-selected={isSelected ? "true" : undefined}
      className={cn(
        "w-[188px] max-w-[188px] rounded-2xl border bg-card px-3 py-2 text-foreground shadow-sm transition-shadow",
        isSelected && "border-primary/70 bg-primary/[0.04] shadow-md ring-2 ring-primary/25"
      )}
    >
      <Handle type="target" position={Position.Left} className="!h-1 !w-1 !border-0 !bg-transparent" />
      <Handle type="source" position={Position.Right} className="!h-1 !w-1 !border-0 !bg-transparent" />
      <div className="flex min-w-0 items-center gap-1">
        <p className="min-w-0 flex-1 truncate text-xs font-semibold">{nodeData.label}</p>
        <NodeValueDisclosure
          value={nodeData.fullLabel}
          triggerLabel={`Show full details: ${nodeData.label} — ${nodeData.documentLabel}`}
          disclosureLabel={`Full mention details: ${nodeData.label} — ${nodeData.documentLabel}`}
        />
      </div>
      <p className="truncate text-[11px] text-muted-foreground">
        {nodeData.role ?? "role not stated"} · {nodeData.documentLabel}
      </p>
      {isSelected ? (
        <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-primary">
          <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
          Selected pair
        </p>
      ) : null}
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

const REVIEW_STATUS_LABELS: Readonly<Record<ReviewStatus, string>> = {
  needs_review: "Needs review",
  accepted_by_reviewer: "Accepted",
  rejected_by_reviewer: "Rejected",
  deferred: "Deferred",
};

const REVIEW_STATUS_OPTIONS: ReadonlyArray<{
  readonly value: ReviewStatus;
  readonly label: string;
}> = [
  { value: "needs_review", label: REVIEW_STATUS_LABELS.needs_review },
  { value: "accepted_by_reviewer", label: REVIEW_STATUS_LABELS.accepted_by_reviewer },
  { value: "rejected_by_reviewer", label: REVIEW_STATUS_LABELS.rejected_by_reviewer },
  { value: "deferred", label: REVIEW_STATUS_LABELS.deferred },
];

const FILTER_OPTIONS: ReadonlyArray<{ readonly value: "all" | ReviewStatus; readonly label: string }> = [
  { value: "all", label: "All" },
  ...REVIEW_STATUS_OPTIONS,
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
  const legendId = useId();

  const visibleCandidates = useMemo(
    () =>
      filter === "all"
        ? candidates
        : candidates.filter((candidate) => candidate.reviewStatus === filter),
    [candidates, filter]
  );

  const selectedCandidate = useMemo(
    () => candidates.find((candidate) => candidate.id === selectedCandidateId),
    [candidates, selectedCandidateId]
  );
  const selectedCandidateHidden =
    selectedCandidate !== undefined &&
    !visibleCandidates.some((candidate) => candidate.id === selectedCandidate.id);

  const selectedMentionIds = useMemo(() => {
    if (
      selectedCandidate === undefined ||
      !visibleCandidates.some((candidate) => candidate.id === selectedCandidate.id)
    ) {
      return new Set<string>();
    }
    return new Set([selectedCandidate.mentionA.id, selectedCandidate.mentionB.id]);
  }, [selectedCandidate, visibleCandidates]);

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
        position: { x: position.x - 100, y: position.y - 28 },
        draggable: false,
        data: { label: shortDocumentLabel(document.filename), filename: document.filename },
      };
    });

    const mentionNodes: MentionFlowNode[] = mentions.map((mention, index) => {
      const position = positionOnCircle(index, total, MENTION_RADIUS);
      const label = mention.displayName ?? mention.mentionKey;
      const role = mention.roleInDocument ?? "role not stated";
      return {
        id: mention.id,
        type: "mention",
        position: { x: position.x - 94, y: position.y - 28 },
        draggable: false,
        data: {
          label,
          role: mention.roleInDocument,
          documentLabel: shortDocumentLabel(mention.documentFilename),
          isSelected: selectedMentionIds.has(mention.id),
          fullLabel: `${label} — ${role} — ${mention.documentFilename}`,
        },
      };
    });

    return [...documentNodes, ...mentionNodes];
  }, [documents, mentions, selectedMentionIds]);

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
        label: `${REVIEW_STATUS_LABELS[candidate.reviewStatus]} · ${candidate.rankingScore.toFixed(0)}`,
        labelStyle: { fill: "var(--foreground)", fontSize: isSelected ? 11 : 10, fontWeight: 600 },
        labelBgStyle: { fill: "var(--card)", fillOpacity: 0.94 },
        labelBgPadding: [4, 2],
        labelBgBorderRadius: 4,
      };
    });

    return [...documentEdges, ...candidateEdges];
  }, [mentions, selectedCandidateId, visibleCandidates]);

  if (mentions.length === 0) {
    return (
      <div className="flex min-h-[360px] min-w-0 flex-col items-center justify-center gap-3 rounded-3xl border border-dashed bg-muted/20 p-6 text-center">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-background text-muted-foreground ring-1 ring-foreground/5">
          <NetworkIcon className="size-5" aria-hidden="true" />
        </span>
        <div className="max-w-sm space-y-1">
          <h3 className="text-sm font-semibold tracking-tight text-foreground">
            No person mentions yet
          </h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Run analysis to extract mentions and build the evidence graph.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-col gap-3 rounded-3xl bg-muted/25 p-3 ring-1 ring-foreground/5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <FilterIcon className="size-3.5" aria-hidden="true" />
              Show links
            </span>
            <div
              className="flex min-w-0 flex-wrap items-center gap-1 rounded-full bg-background/70 p-1 ring-1 ring-foreground/5"
              role="group"
              aria-label="Filter candidate links by review status"
            >
              {FILTER_OPTIONS.map((option) => {
                const isActive = filter === option.value;
                return (
                  <Button
                    key={option.value}
                    type="button"
                    size="xs"
                    variant={isActive ? "outline" : "ghost"}
                    className={cn(
                      "rounded-full px-2.5",
                      isActive
                        ? "bg-background text-foreground shadow-sm hover:bg-background dark:bg-background dark:hover:bg-background"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                    aria-pressed={isActive}
                    onClick={() => setFilter(option.value)}
                  >
                    {option.label}
                  </Button>
                );
              })}
            </div>
          </div>
          <p
            className="text-xs tabular-nums text-muted-foreground"
            aria-live="polite"
            aria-atomic="true"
          >
            {`Showing ${visibleCandidates.length} of ${candidates.length} candidate links`}
          </p>
        </div>
        {selectedCandidateHidden ? (
          <p
            role="status"
            className="rounded-2xl bg-background/70 px-3 py-2 text-xs leading-relaxed text-muted-foreground ring-1 ring-foreground/5"
          >
            <span className="font-medium text-foreground">
              Selected link is hidden by this filter.
            </span>{" "}
            Choose “All” or another status to highlight it again.
          </p>
        ) : null}
      </div>

      <div className="h-[560px] w-full min-w-0 overflow-hidden rounded-3xl border bg-background/60">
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

      <section
        aria-labelledby={legendId}
        className="min-w-0 rounded-3xl bg-muted/25 px-3 py-3 ring-1 ring-foreground/5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3
            id={legendId}
            className="text-xs font-semibold tracking-tight text-foreground"
          >
            Graph legend
          </h3>
          <span className="text-[11px] text-muted-foreground">
            Line width = match ranking score
          </span>
        </div>
        <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
          {REVIEW_STATUS_OPTIONS.map((option) => (
            <li key={option.value} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-1 w-5 rounded-full"
                style={{ backgroundColor: REVIEW_STATUS_COLORS[option.value] }}
              />
              {option.label}
            </li>
          ))}
          <li className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-0 w-5 border-t-2 border-dashed border-muted-foreground"
            />
            Conflicting evidence
          </li>
        </ul>
        <p className="mt-3 flex items-start gap-1.5 border-t border-border/70 pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
          <InfoIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            Edges are provisional hypotheses until reviewed — not verified identities. Documents are
            shown as records; mentions are people described within one record.
          </span>
        </p>
      </section>
    </div>
  );
}
