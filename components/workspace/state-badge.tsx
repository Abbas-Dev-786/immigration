import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  Clock3Icon,
  Loader2Icon,
  XCircleIcon,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { CaseStatus, DocumentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

interface StatusVisual {
  readonly label: string;
  readonly icon: LucideIcon;
  readonly className: string;
}

const DOCUMENT_STATUS_VISUALS: Record<DocumentStatus, StatusVisual> = {
  queued: {
    label: "Queued",
    icon: Clock3Icon,
    className: "border-border bg-muted text-muted-foreground",
  },
  processing: {
    label: "Processing",
    icon: Loader2Icon,
    className:
      "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-950/40 dark:text-blue-200",
  },
  completed: {
    label: "Completed",
    icon: CheckCircle2Icon,
    className:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-200",
  },
  failed: {
    label: "Failed",
    icon: XCircleIcon,
    className:
      "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200",
  },
  needs_review: {
    label: "Needs review",
    icon: AlertTriangleIcon,
    className:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100",
  },
};

const CASE_STATUS_VISUALS: Record<CaseStatus, StatusVisual> = {
  draft: {
    label: "Draft",
    icon: Clock3Icon,
    className: "border-border bg-muted text-muted-foreground",
  },
  processing: {
    label: "Processing",
    icon: Loader2Icon,
    className:
      "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-950/40 dark:text-blue-200",
  },
  review: {
    label: "In review",
    icon: AlertTriangleIcon,
    className:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100",
  },
  completed: {
    label: "Completed",
    icon: CheckCircle2Icon,
    className:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-200",
  },
  failed: {
    label: "Failed",
    icon: XCircleIcon,
    className:
      "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200",
  },
};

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
