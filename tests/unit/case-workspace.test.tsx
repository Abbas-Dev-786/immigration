// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { CaseWorkspace } from "@/components/workspace/case-workspace"

vi.mock("@/components/ui/tabs", () => ({
  Tabs: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TabsContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  TabsList: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  TabsTrigger: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}))

vi.mock("@/components/workspace/audit-timeline", () => ({
  AuditTimeline: () => <div data-testid="audit-timeline" />,
}))
vi.mock("@/components/workspace/candidate-detail", () => ({
  CandidateDetail: () => <div data-testid="candidate-detail" />,
}))
vi.mock("@/components/workspace/candidate-table", () => ({
  CandidateTable: () => <div data-testid="candidate-table" />,
}))
vi.mock("@/components/workspace/case-workspace-panel", () => ({
  CaseWorkspacePanel: () => <div data-testid="case-workspace-panel" />,
}))
vi.mock("@/components/workspace/evidence-graph", () => ({
  EvidenceGraph: () => <div data-testid="evidence-graph" />,
}))
vi.mock("@/components/workspace/run-history", () => ({
  RunHistory: () => <div data-testid="run-history" />,
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("CaseWorkspace export placement", () => {
  it("does not duplicate the cockpit Export Center proof-pack download", () => {
    render(
      <CaseWorkspace
        caseId="case-1"
        documents={[]}
        mentions={[]}
        candidates={[]}
        runs={[]}
        auditEvents={[]}
      />
    )

    expect(screen.queryByRole("link", { name: "Export proof pack" })).toBeNull()
  })
})
