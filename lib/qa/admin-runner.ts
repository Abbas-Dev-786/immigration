import "server-only"

import { appendCaseEvent } from "@/lib/audit"
import { listChecklistItems } from "@/lib/data/checklists"
import {
  deleteQaFinding,
  insertQaFinding,
  listQaFindings,
  updateQaFinding,
} from "@/lib/data/qa"
import { listDocuments } from "@/lib/data/documents"
import { listCaseMentionsWithFacts } from "@/lib/data/mentions"
import { getServerEnv } from "@/lib/env/server"
import type { AdminSupabaseClient } from "@/lib/supabase/admin"

import { runCaseQa, type QaRunSummary, type QaServiceStore } from "./service"
import type { QaFactInput } from "./rules"

function createSupabaseQaStore(admin: AdminSupabaseClient): QaServiceStore {
  return {
    listDocuments: (caseId) => listDocuments(admin, caseId),
    listChecklistItems: (caseId) => listChecklistItems(admin, caseId),
    async listFacts(caseId): Promise<QaFactInput[]> {
      const mentions = await listCaseMentionsWithFacts(admin, caseId)
      return mentions.flatMap((entry) =>
        entry.facts.map((fact) => ({
          id: fact.id,
          documentId: entry.mention.document_id,
          attributeType: fact.attribute_type,
          rawValue: fact.raw_value,
          calendarSystem: fact.calendar_system,
          identifierType: fact.identifier_type,
          relationshipRole: fact.relationship_role,
          relationshipPerson: fact.relationship_person,
          sourcePage: fact.source_page,
          sourceQuote: fact.source_quote,
          sourceLocatorStatus: fact.source_locator_status,
        }))
      )
    },
    listExistingFindings: (caseId) => listQaFindings(admin, caseId),
    insertFinding: (input) => insertQaFinding(admin, input),
    updateFinding: (id, patch) => updateQaFinding(admin, id, patch),
    deleteFinding: (id) => deleteQaFinding(admin, id),
    appendEvent: (input) => appendCaseEvent(admin, input),
  }
}

export async function runCaseQaForAdmin(
  admin: AdminSupabaseClient,
  params: {
    readonly caseId: string
    readonly actorId: string | null
    readonly now?: Date
  }
): Promise<QaRunSummary> {
  const env = getServerEnv()
  return runCaseQa({
    caseId: params.caseId,
    actorId: params.actorId,
    now: params.now,
    staleFinancialDays: env.STALE_FINANCIAL_DOCUMENT_DAYS,
    store: createSupabaseQaStore(admin),
  })
}
