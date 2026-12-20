import "server-only"

import type { AppendCaseEventInput } from "@/lib/audit"
import type {
  ChecklistItemRow,
  DocumentRow,
  QaFindingInsert,
  QaFindingRow,
  QaFindingUpdate,
  QaSeverity,
} from "@/lib/supabase/database.types"

import {
  buildQaFindings,
  type QaFactInput,
  type QaIntakeFactInput,
} from "./rules"

export interface QaServiceStore {
  listDocuments(caseId: string): Promise<DocumentRow[]>
  listChecklistItems(caseId: string): Promise<ChecklistItemRow[]>
  listFacts(caseId: string): Promise<QaFactInput[]>
  listIntakeFacts?(caseId: string): Promise<QaIntakeFactInput[]>
  listExistingFindings(caseId: string): Promise<QaFindingRow[]>
  insertFinding(input: QaFindingInsert): Promise<QaFindingRow>
  updateFinding(id: string, patch: QaFindingUpdate): Promise<QaFindingRow>
  deleteFinding(id: string): Promise<void>
  appendEvent(input: AppendCaseEventInput): Promise<void>
}

export interface QaRunSummary {
  readonly findings: number
  readonly open: number
  readonly resolved: number
  readonly dismissed: number
  readonly critical: number
  readonly warning: number
  readonly info: number
}

export interface RunCaseQaParams {
  readonly caseId: string
  readonly actorId: string | null
  readonly now?: Date
  readonly staleFinancialDays: number
  readonly store: QaServiceStore
}

function countSeverity(
  severities: readonly QaSeverity[],
  severity: QaSeverity
): number {
  return severities.filter((value) => value === severity).length
}

export async function runCaseQa(
  params: RunCaseQaParams
): Promise<QaRunSummary> {
  const [documents, checklistItems, facts, existing, intakeFacts] =
    await Promise.all([
      params.store.listDocuments(params.caseId),
      params.store.listChecklistItems(params.caseId),
      params.store.listFacts(params.caseId),
      params.store.listExistingFindings(params.caseId),
      params.store.listIntakeFacts !== undefined
        ? params.store.listIntakeFacts(params.caseId)
        : Promise.resolve([]),
    ])

  const drafts = buildQaFindings({
    now: params.now ?? new Date(),
    staleFinancialDays: params.staleFinancialDays,
    documents: documents.map((document) => ({
      id: document.id,
      filename: document.filename,
      mimeType: document.mime_type,
      checklistItemId: document.checklist_item_id,
      status: document.status,
      errorMessage: document.error_message,
    })),
    checklistItems: checklistItems.map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category,
      required: item.required,
      status: item.status,
    })),
    facts,
    intakeFacts,
  })

  const existingByFingerprint = new Map(
    existing.map((finding) => [finding.fingerprint, finding] as const)
  )
  const seen = new Set<string>()
  const statuses: QaFindingRow["status"][] = []

  for (const draft of drafts) {
    seen.add(draft.fingerprint)
    const previous = existingByFingerprint.get(draft.fingerprint)
    if (previous !== undefined) {
      const updated = await params.store.updateFinding(previous.id, {
        checklist_item_id: draft.checklistItemId,
        document_id: draft.documentId,
        rule_id: draft.ruleId,
        rule_version: draft.ruleVersion,
        severity: draft.severity,
        title: draft.title,
        description: draft.description,
        evidence: draft.evidence,
      })
      statuses.push(updated.status)
    } else {
      const inserted = await params.store.insertFinding({
        case_id: params.caseId,
        checklist_item_id: draft.checklistItemId,
        document_id: draft.documentId,
        rule_id: draft.ruleId,
        rule_version: draft.ruleVersion,
        severity: draft.severity,
        status: "open",
        fingerprint: draft.fingerprint,
        title: draft.title,
        description: draft.description,
        evidence: draft.evidence,
      })
      statuses.push(inserted.status)
    }
  }

  for (const previous of existing) {
    if (!seen.has(previous.fingerprint) && previous.status === "open") {
      await params.store.deleteFinding(previous.id)
    }
  }

  const summary: QaRunSummary = {
    findings: drafts.length,
    open: statuses.filter((status) => status === "open").length,
    resolved: statuses.filter((status) => status === "resolved").length,
    dismissed: statuses.filter((status) => status === "dismissed").length,
    critical: countSeverity(
      drafts.map((draft) => draft.severity),
      "critical"
    ),
    warning: countSeverity(
      drafts.map((draft) => draft.severity),
      "warning"
    ),
    info: countSeverity(
      drafts.map((draft) => draft.severity),
      "info"
    ),
  }

  await params.store.appendEvent({
    caseId: params.caseId,
    eventType: "qa_completed",
    actorId: params.actorId,
    payload: {
      findings: summary.findings,
      open: summary.open,
      critical: summary.critical,
      warning: summary.warning,
      info: summary.info,
    },
  })

  return summary
}
