import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  CircleSlashIcon,
  Clock3Icon,
  HelpCircleIcon,
  Loader2Icon,
  MinusCircleIcon,
  XCircleIcon,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  getComparisonStateLabel,
  getReviewLabelTitle,
  getReviewStatusLabel,
} from "@/lib/labels";
import type {
  CaseStatus,
  ComparisonStatus,
  DocumentStatus,
  ReviewStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface StatusVisual {
  readonly label: string;
  readonly icon: LucideIcon;
  readonly className: string;
}

const NEUTRAL = "border-border bg-muted text-muted-foreground";
const EMERALD =
  "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-200";
const AMBER =
  "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100";
const RED =
  "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200";
const BLUE =
  "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-950/40 dark:text-blue-200";
const VIOLET =
  "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-500/30 dark:bg-violet-950/40 dark:text-violet-200";

const DOCUMENT_STATUS_VISUALS: Record<DocumentStatus, StatusVisual> = {
  queued: { label: "Queued", icon: Clock3Icon, className: NEUTRAL },
  processing: { label: "Processing", icon: Loader2Icon, className: BLUE },
  completed: { label: "Completed", icon: CheckCircle2Icon, className: EMERALD },
  failed: { label: "Failed", icon: XCircleIcon, className: RED },
  needs_review: { label: "Needs review", icon: AlertTriangleIcon, className: AMBER },
};

const CASE_STATUS_VISUALS: Record<CaseStatus, StatusVisual> = {
  draft: { label: "Draft", icon: Clock3Icon, className: NEUTRAL },
  processing: { label: "Processing", icon: Loader2Icon, className: BLUE },
  review: { label: "In review", icon: AlertTriangleIcon, className: AMBER },
  completed: { label: "Completed", icon: CheckCircle2Icon, className: EMERALD },
  failed: { label: "Failed", icon: XCircleIcon, className: RED },
};

const COMPARISON_STATE_VISUALS: Record<ComparisonStatus, StatusVisual> = {
  agree: { label: getComparisonStateLabel("agree"), icon: CheckCircle2Icon, className: EMERALD },
  possible_equivalent: {
    label: getComparisonStateLabel("possible_equivalent"),
    icon: HelpCircleIcon,
    className: BLUE,
  },
  conflict: { label: getComparisonStateLabel("conflict"), icon: AlertTriangleIcon, className: RED },
  missing: { label: getComparisonStateLabel("missing"), icon: MinusCircleIcon, className: NEUTRAL },
  not_comparable: {
    label: getComparisonStateLabel("not_comparable"),
    icon: CircleSlashIcon,
    className: NEUTRAL,
  },
};

const REVIEW_STATUS_VISUALS: Record<ReviewStatus, StatusVisual> = {
  needs_review: { label: getReviewStatusLabel("needs_review"), icon: Clock3Icon, className: AMBER },
  accepted_by_reviewer: {
    label: getReviewStatusLabel("accepted_by_reviewer"),
    icon: CheckCircle2Icon,
    className: EMERALD,
  },
  rejected_by_reviewer: {
    label: getReviewStatusLabel("rejected_by_reviewer"),
    icon: XCircleIcon,
    className: RED,
  },
  deferred: { label: getReviewStatusLabel("deferred"), icon: Clock3Icon, className: VIOLET },
};

const REVIEW_LABEL_VISUALS: Readonly<Record<string, StatusVisual>> = {
  high_support_needs_review: {
    label: getReviewLabelTitle("high_support_needs_review"),
    icon: CheckCircle2Icon,
    className: EMERALD,
  },
  mixed_evidence_needs_review: {
    label: getReviewLabelTitle("mixed_evidence_needs_review"),
    icon: HelpCircleIcon,
    className: AMBER,
  },
  insufficient_evidence: {
    label: getReviewLabelTitle("insufficient_evidence"),
    icon: MinusCircleIcon,
    className: NEUTRAL,
  },
  conflicting_evidence: {
    label: getReviewLabelTitle("conflicting_evidence"),
    icon: AlertTriangleIcon,
    className: RED,
  },
};

function VisualBadge({ visual }: { readonly visual: StatusVisual }) {
  const Icon = visual.icon;
  return (
    <Badge variant="outline" className={cn("gap-1", visual.className)}>
      <Icon className="size-3" aria-hidden="true" />
      {visual.label}
    </Badge>
  );
}

export function DocumentStatusBadge({ status }: { readonly status: DocumentStatus }) {
  const visual = DOCUMENT_STATUS_VISUALS[status];
  const Icon = visual.icon;
  return (
    <Badge variant="outline" className={cn("gap-1", visual.className)}>
      <Icon
        className={cn("size-3", status === "processing" && "animate-spin")}
        aria-hidden="true"
      />
      {visual.label}
    </Badge>
  );
}

export function CaseStatusBadge({ status }: { readonly status: CaseStatus }) {
  const visual = CASE_STATUS_VISUALS[status];
  const Icon = visual.icon;
  return (
    <Badge variant="outline" className={cn("gap-1", visual.className)}>
      <Icon
        className={cn("size-3", status === "processing" && "animate-spin")}
        aria-hidden="true"
      />
      {visual.label}
    </Badge>
  );
}

export function ComparisonStateBadge({ state }: { readonly state: ComparisonStatus }) {
  return <VisualBadge visual={COMPARISON_STATE_VISUALS[state]} />;
}

export function ReviewStatusBadge({ status }: { readonly status: ReviewStatus }) {
  return <VisualBadge visual={REVIEW_STATUS_VISUALS[status]} />;
}

export function ReviewLabelBadge({ label }: { readonly label: string | null }) {
  const visual = label !== null ? REVIEW_LABEL_VISUALS[label] : undefined;
  if (visual === undefined) {
    return (
      <Badge variant="outline" className={cn("gap-1", NEUTRAL)}>
        <MinusCircleIcon className="size-3" aria-hidden="true" />
        Not ranked
      </Badge>
    );
  }
  return <VisualBadge visual={visual} />;
}
