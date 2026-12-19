import type { ReactNode } from "react"

export interface WorkspaceShellProps {
  readonly children: ReactNode
  readonly inspector: ReactNode
  readonly evidenceTray?: ReactNode
}

/**
 * Responsive two-pane case cockpit. Mobile and tablet use one readable column;
 * laptop keeps a narrowed inspector beside the evidence canvas; desktop gives
 * the canvas most of the space beside a comfortable fixed-width inspector.
 */
export function WorkspaceShell({
  children,
  inspector,
  evidenceTray,
}: WorkspaceShellProps) {
  return (
    <div
      data-slot="workspace-shell"
      className="grid w-full min-w-0 max-w-full grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,22rem)] xl:grid-cols-[minmax(0,1fr)_400px]"
    >
      <section
        aria-labelledby="evidence-canvas-pane-title"
        className="flex min-w-0 max-w-full flex-col gap-4"
      >
        <h2 id="evidence-canvas-pane-title" className="sr-only">
          Evidence canvas
        </h2>
        {children}
        {evidenceTray !== undefined && evidenceTray !== null ? (
          <div
            data-slot="evidence-tray-slot"
            className="min-w-0 max-w-full"
          >
            {evidenceTray}
          </div>
        ) : null}
      </section>

      <section
        aria-labelledby="candidate-inspector-pane-title"
        className="min-w-0 max-w-full"
      >
        <h2 id="candidate-inspector-pane-title" className="sr-only">
          Candidate inspector
        </h2>
        {inspector}
      </section>
    </div>
  )
}
