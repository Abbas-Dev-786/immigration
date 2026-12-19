import { CheckIcon, CircleIcon } from "lucide-react"

import { cn } from "@/lib/utils"

export interface GuidedWorkflowStripProps {
  readonly documentCount: number
  readonly candidateCount: number
  readonly hasUsableRun: boolean
  readonly selectedCandidateId: string | null
  readonly hasCrossExamination: boolean
  readonly selectedCandidateHasDecision: boolean
}

type WorkflowStepId =
  "upload" | "run" | "review" | "cross-examine" | "decision" | "export"

type StepState = "done" | "next" | "ready"

interface WorkflowStep {
  readonly id: WorkflowStepId
  readonly label: string
  readonly state: StepState
}

function getNextStepId({
  documentCount,
  hasUsableRun,
  candidateCount,
  selectedCandidateId,
  hasCrossExamination,
  selectedCandidateHasDecision,
}: GuidedWorkflowStripProps): WorkflowStepId {
  if (documentCount === 0) return "upload"
  if (!hasUsableRun) return "run"
  if (candidateCount === 0 || selectedCandidateId === null) return "review"
  if (selectedCandidateHasDecision) return "export"
  if (!hasCrossExamination) return "cross-examine"
  return "decision"
}

function getStepState(
  stepId: WorkflowStepId,
  nextStepId: WorkflowStepId,
  props: GuidedWorkflowStripProps
): StepState {
  if (stepId === nextStepId) return "next"

  switch (stepId) {
    case "upload":
      return props.documentCount > 0 ? "done" : "ready"
    case "run":
      return props.hasUsableRun ? "done" : "ready"
    case "review":
      return props.selectedCandidateId !== null ? "done" : "ready"
    case "cross-examine":
      return props.hasCrossExamination ? "done" : "ready"
    case "decision":
      return props.selectedCandidateHasDecision ? "done" : "ready"
    case "export":
      return "ready"
  }
}

function getStateLabel(state: StepState): string {
  if (state === "done") return "Done"
  if (state === "next") return "Next"
  return "Ready"
}

function getNextStepLabel(
  stepId: WorkflowStepId,
  props: GuidedWorkflowStripProps
): string {
  if (stepId === "review" && props.candidateCount > 0) {
    return "Select a candidate"
  }

  const labels: Readonly<Record<WorkflowStepId, string>> = {
    upload: "Upload documents",
    run: "Run analysis",
    review: "Review candidates",
    "cross-examine": "Cross-examine",
    decision: "Record decision",
    export: "Export proof pack",
  }
  return labels[stepId]
}

export function GuidedWorkflowStrip(props: GuidedWorkflowStripProps) {
  const nextStepId = getNextStepId(props)

  const stepLabels: readonly {
    readonly id: WorkflowStepId
    readonly label: string
  }[] = [
    { id: "upload", label: "Upload documents" },
    { id: "run", label: "Run analysis" },
    { id: "review", label: "Review candidates" },
    { id: "cross-examine", label: "Cross-examine" },
    { id: "decision", label: "Record decision" },
    { id: "export", label: "Export proof pack" },
  ]

  const steps: readonly WorkflowStep[] = stepLabels.map((step) => ({
    ...step,
    state: getStepState(step.id, nextStepId, props),
  }))

  return (
    <nav
      aria-label="Reviewer workflow"
      className="rounded-4xl border bg-background/70 p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-primary">
          Next: {getNextStepLabel(nextStepId, props)}
        </p>
        <p className="text-xs text-muted-foreground">
          Human reviewer decides · AI only prepares evidence
        </p>
      </div>

      <ol className="mt-3 flex flex-wrap gap-2">
        {steps.map((step) => (
          <li
            key={step.id}
            aria-current={step.state === "next" ? "step" : undefined}
            className={cn(
              "flex max-w-full min-w-0 items-center gap-2 rounded-3xl border px-3 py-2 text-xs break-words",
              step.state === "done" &&
                "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100",
              step.state === "next" &&
                "border-primary/40 bg-primary/10 text-primary",
              step.state === "ready" &&
                "border-border bg-muted/40 text-muted-foreground"
            )}
          >
            {step.state === "done" ? (
              <CheckIcon className="size-3.5" aria-hidden="true" />
            ) : (
              <CircleIcon
                className={cn(
                  "size-3.5",
                  step.state === "next" && "fill-primary/20"
                )}
                aria-hidden="true"
              />
            )}
            <span className="font-medium">{step.label}</span>
            <span className="sr-only"> — </span>
            <span>{getStateLabel(step.state)}</span>
          </li>
        ))}
      </ol>
    </nav>
  )
}
