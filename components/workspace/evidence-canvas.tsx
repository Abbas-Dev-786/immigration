"use client"

import { useState, useSyncExternalStore, type ReactNode } from "react"
import { ListIcon, NetworkIcon, ScrollTextIcon } from "lucide-react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export interface EvidenceCanvasProps {
  readonly graph: ReactNode
  readonly candidates: ReactNode
  readonly audit: ReactNode
}

type EvidenceView = "graph" | "candidates" | "audit"

const MOBILE_MEDIA_QUERY = "(max-width: 767px)"

function subscribeToMobileViewport(onStoreChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => undefined
  }

  const mediaQuery = window.matchMedia(MOBILE_MEDIA_QUERY)
  mediaQuery.addEventListener("change", onStoreChange)
  return () => mediaQuery.removeEventListener("change", onStoreChange)
}

function getMobileViewportSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false
  }
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches
}

function getServerMobileViewportSnapshot(): boolean {
  return false
}

/**
 * Primary review surface. Graph, candidates, and audit share one segmented
 * control so the reviewer always has a single place to inspect case evidence.
 * Below the md breakpoint the scannable Candidates view opens first; Graph
 * remains one tap away.
 */
export function EvidenceCanvas({
  graph,
  candidates,
  audit,
}: EvidenceCanvasProps) {
  const isMobileViewport = useSyncExternalStore(
    subscribeToMobileViewport,
    getMobileViewportSnapshot,
    getServerMobileViewportSnapshot
  )
  const [selectedView, setSelectedView] = useState<EvidenceView | null>(null)
  const activeView =
    selectedView ?? (isMobileViewport ? "candidates" : "graph")

  return (
    <Tabs
      value={activeView}
      onValueChange={(value) => setSelectedView(value as EvidenceView)}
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
