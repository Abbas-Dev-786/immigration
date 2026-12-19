import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { DeleteCaseDialog } from "@/components/cases/delete-case-dialog"
import { CaseCockpitHeader } from "@/components/workspace/case-cockpit-header"
import { CaseWorkspace } from "@/components/workspace/case-workspace"
import { ExportCenter } from "@/components/workspace/export-center"
import { GuidedWorkflowStrip } from "@/components/workspace/guided-workflow-strip"
import { requirePageUser } from "@/lib/auth"
import { listAuditEvents } from "@/lib/data/audit"
import { listCandidatesForCase } from "@/lib/data/candidates"
import { getCaseById } from "@/lib/data/cases"
import { listDocuments } from "@/lib/data/documents"
import { listCaseMentionsWithFacts } from "@/lib/data/mentions"
import { listRuns } from "@/lib/data/runs"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import type { MentionWithFacts } from "@/lib/types"

export const metadata: Metadata = { title: "Case workspace" }

export default async function CaseWorkspacePage({
  params,
}: {
  params: Promise<{ caseId: string }>
}) {
  const { caseId } = await params
  const user = await requirePageUser()

  const supabase = await createServerSupabaseClient()
  const caseRow = await getCaseById(supabase, caseId)
  if (caseRow === null) notFound()

  const [documents, mentionRows, candidates, runs, auditEvents] =
    await Promise.all([
      listDocuments(supabase, caseId),
      listCaseMentionsWithFacts(supabase, caseId),
      listCandidatesForCase(supabase, caseId),
      listRuns(supabase, caseId),
      listAuditEvents(supabase, caseId, { id: user.id, email: user.email }),
    ])

  const documentNameById = new Map(
    documents.map((document) => [document.id, document.filename] as const)
  )

  const mentions: MentionWithFacts[] = mentionRows.map((row) => ({
    id: row.mention.id,
    documentId: row.mention.document_id,
    documentFilename: documentNameById.get(row.mention.document_id) ?? "",
    mentionKey: row.mention.mention_key,
    roleInDocument: row.mention.role_in_document,
    displayName: row.mention.display_name,
    extractionStatus: row.mention.extraction_status,
    facts: [...row.facts],
  }))

  const conflictCount = candidates.reduce(
    (total, candidate) => total + candidate.conflictCount,
    0
  )
  const latestRun = runs[0] ?? null
  const hasUsableRun = runs.some(
    (run) => run.status === "completed" || run.status === "partial"
  )

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/cases"
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
        All cases
      </Link>

      <CaseCockpitHeader
        caseRow={caseRow}
        documentCount={documents.length}
        candidateCount={candidates.length}
        conflictCount={conflictCount}
        latestRun={latestRun}
      >
        <ExportCenter caseId={caseRow.id} />
        <DeleteCaseDialog
          caseId={caseRow.id}
          caseTitle={caseRow.title}
          redirectAfterDelete
        />
      </CaseCockpitHeader>

      <GuidedWorkflowStrip
        documentCount={documents.length}
        candidateCount={candidates.length}
        hasUsableRun={hasUsableRun}
        selectedCandidateId={null}
        hasCrossExamination={false}
        selectedCandidateHasDecision={false}
      />

      <CaseWorkspace
        caseId={caseRow.id}
        documents={documents}
        mentions={mentions}
        candidates={candidates}
        runs={runs}
        auditEvents={auditEvents}
      />
    </div>
  )
}
