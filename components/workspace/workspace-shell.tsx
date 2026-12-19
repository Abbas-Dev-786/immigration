import type { ReactNode } from "react"

export interface WorkspaceShellProps {
  readonly children: ReactNode
  readonly inspector: ReactNode
  readonly evidenceTray?: ReactNode
}

/**
 * Responsive two-pane case cockpit: the evidence workspace owns the available
 * width while the inspector stays a comfortable fixed width on wide screens.
 * Below the xl breakpoint the panes stack in a single readable column.
 */
export function WorkspaceShell({
  children,
  inspector,
  evidenceTray,
}: WorkspaceShellProps) {
  return (
    <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <section
        aria-labelledby="evidence-canvas-pane-title"
        className="flex min-w-0 flex-col gap-4"
      >
        <h2 id="evidence-canvas-pane-title" className="sr-only">
          Evidence canvas
        </h2>
        {children}
        {evidenceTray !== undefined && evidenceTray !== null ? (
          <div className="min-w-0">{evidenceTray}</div>
        ) : null}
      </section>

      <section
        aria-labelledby="candidate-inspector-pane-title"
        className="min-w-0"
      >
        <h2 id="candidate-inspector-pane-title" className="sr-only">
          Candidate inspector
        </h2>
        {inspector}
      </section>
    </div>
  )
}
