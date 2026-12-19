import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { CaseCockpit } from "@/components/workspace/case-cockpit"
import { requirePageUser } from "@/lib/auth"
import { listAuditEvents } from "@/lib/data/audit"
import { listCandidatesForCase } from "@/lib/data/candidates"
import { getCaseById } from "@/lib/data/cases"
import { listCrossExaminationsForCase } from "@/lib/data/cross-examinations"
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

  const [documents, mentionRows, candidates, runs, auditEvents, crossExaminations] =
    await Promise.all([
      listDocuments(supabase, caseId),
      listCaseMentionsWithFacts(supabase, caseId),
      listCandidatesForCase(supabase, caseId),
      listRuns(supabase, caseId),
      listAuditEvents(supabase, caseId, { id: user.id, email: user.email }),
      listCrossExaminationsForCase(supabase, caseId),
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

  const initialCrossExaminationCandidateIds = [
    ...new Set(crossExaminations.map((record) => record.candidateId)),
  ]

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/cases"
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
        All cases
      </Link>

      <CaseCockpit
        caseRow={caseRow}
        documents={documents}
        mentions={mentions}
        candidates={candidates}
        runs={runs}
        auditEvents={auditEvents}
        initialCrossExaminationCandidateIds={
          initialCrossExaminationCandidateIds
        }
      />
    </div>
  )
}
