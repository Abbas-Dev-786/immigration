import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { CaseCockpit } from "@/components/workspace/case-cockpit"
import { requirePageUser } from "@/lib/auth"
import { listAuditEvents } from "@/lib/data/audit"
import { listCandidatesForCase } from "@/lib/data/candidates"
import { getCaseById } from "@/lib/data/cases"
import { listChecklistItems } from "@/lib/data/checklists"
import { getClientById } from "@/lib/data/clients"
import { listCrossExaminationsForCase } from "@/lib/data/cross-examinations"
import { listDocumentVersions } from "@/lib/data/document-versions"
import { listDocuments } from "@/lib/data/documents"
import { listIntakeAnswers, listIntakeSessions } from "@/lib/data/intakes"
import { listCaseMentionsWithFacts } from "@/lib/data/mentions"
import { listQaFindings } from "@/lib/data/qa"
import { getPlaybook } from "@/lib/playbooks/catalog"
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

  const showChecklist =
    caseRow.client_id !== null || caseRow.template_key !== null
  const [
    documents,
    mentionRows,
    candidates,
    runs,
    auditEvents,
    crossExaminations,
    checklistItems,
    client,
    documentVersions,
    qaFindings,
  ] = await Promise.all([
    listDocuments(supabase, caseId),
    listCaseMentionsWithFacts(supabase, caseId),
    listCandidatesForCase(supabase, caseId),
    listRuns(supabase, caseId),
    listAuditEvents(supabase, caseId, { id: user.id, email: user.email }),
    listCrossExaminationsForCase(supabase, caseId),
    showChecklist ? listChecklistItems(supabase, caseId) : Promise.resolve([]),
    caseRow.client_id !== null
      ? getClientById(supabase, caseRow.client_id)
      : Promise.resolve(null),
    showChecklist
      ? listDocumentVersions(supabase, caseId)
      : Promise.resolve([]),
    showChecklist ? listQaFindings(supabase, caseId) : Promise.resolve([]),
  ])

  const playbook = getPlaybook(caseRow.playbook_key, caseRow.playbook_version)
  const intakeSessions =
    playbook !== null ? await listIntakeSessions(supabase, caseId) : []
  const latestIntakeSession = intakeSessions[0] ?? null
  const intakeAnswers =
    latestIntakeSession !== null
      ? await listIntakeAnswers(supabase, latestIntakeSession.id)
      : []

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
        checklist={
          showChecklist ? { client, items: checklistItems } : undefined
        }
        documentVersions={showChecklist ? documentVersions : undefined}
        qaFindings={showChecklist ? qaFindings : undefined}
        intake={
          playbook !== null
            ? { playbook, session: latestIntakeSession, answers: intakeAnswers }
            : undefined
        }
      />
    </div>
  )
}
