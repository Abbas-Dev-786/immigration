import type { ReactNode } from "react"
import { ListIcon, NetworkIcon, ScrollTextIcon } from "lucide-react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export interface EvidenceCanvasProps {
  readonly graph: ReactNode
  readonly candidates: ReactNode
  readonly audit: ReactNode
}

/**
 * Primary review surface. Graph, candidates, and audit share one segmented
 * control so the reviewer always has a single place to inspect case evidence.
 */
export function EvidenceCanvas({
  graph,
  candidates,
  audit,
}: EvidenceCanvasProps) {
  return (
    <Tabs
      defaultValue="graph"
      className="min-w-0 gap-0 overflow-hidden rounded-4xl bg-card text-card-foreground shadow-md ring-1 ring-foreground/5 dark:ring-foreground/10"
    >
      <div className="border-b p-3 sm:p-4">
        <TabsList
          aria-label="Evidence canvas views"
          className="grid w-full grid-cols-3 sm:inline-flex sm:w-fit"
        >
          <TabsTrigger value="graph" className="min-w-0">
            <NetworkIcon aria-hidden="true" />
            <span className="truncate">Graph</span>
          </TabsTrigger>
          <TabsTrigger value="candidates" className="min-w-0">
            <ListIcon aria-hidden="true" />
            <span className="truncate">Candidates</span>
          </TabsTrigger>
          <TabsTrigger value="audit" className="min-w-0">
            <ScrollTextIcon aria-hidden="true" />
            <span className="truncate">Audit</span>
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="graph" className="min-w-0 p-3 sm:p-4">
        {graph}
      </TabsContent>
      <TabsContent value="candidates" className="min-w-0 p-3 sm:p-4">
        {candidates}
      </TabsContent>
      <TabsContent value="audit" className="min-w-0 p-3 sm:p-4">
        {audit}
      </TabsContent>
    </Tabs>
  )
}
