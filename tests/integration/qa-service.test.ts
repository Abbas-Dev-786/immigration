import { describe, expect, it } from "vitest"

import type { AppendCaseEventInput } from "@/lib/audit"
import { runCaseQa, type QaServiceStore } from "@/lib/qa/service"
import type { QaIntakeFactInput } from "@/lib/qa/rules"
import type {
  ChecklistItemRow,
  DocumentRow,
  QaFindingInsert,
  QaFindingRow,
  QaFindingUpdate,
} from "@/lib/supabase/database.types"

function item(overrides: Partial<ChecklistItemRow>): ChecklistItemRow {
  return {
    id: "item-1",
    case_id: "case-1",
    title: "Passport bio page",
    description: null,
    category: "identity",
    required: true,
    status: "received",
    sort_order: 0,
    single_package: false,
    consultant_note: null,
    approved_at: null,
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:00:00.000Z",
    ...overrides,
  }
}

function doc(
  id: string,
  filename: string,
  checklistItemId: string | null
): DocumentRow {
  return {
    id,
    case_id: "case-1",
    filename,
    mime_type: "application/pdf",
    storage_path: `owner-1/case-1/${id}.pdf`,
    file_sha256: "a".repeat(64),
    page_count: 1,
    status: "completed",
    error_code: null,
    error_message: null,
    extraction_run_id: null,
    checklist_item_id: checklistItemId,
    upload_source: "client",
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:00:00.000Z",
  }
}

class MemoryQaStore implements QaServiceStore {
  readonly events: AppendCaseEventInput[] = []
  findings: QaFindingRow[] = []
  intakeFacts: QaIntakeFactInput[] = []
  private counter = 0

  constructor(
    readonly documents: DocumentRow[],
    readonly checklistItems: ChecklistItemRow[],
    readonly facts: Awaited<ReturnType<QaServiceStore["listFacts"]>>
  ) {}

  async listDocuments(caseId: string) {
    return this.documents.filter((entry) => entry.case_id === caseId)
  }
  async listChecklistItems(caseId: string) {
    return this.checklistItems.filter((entry) => entry.case_id === caseId)
  }
  async listFacts(caseId: string) {
    void caseId
    return this.facts
  }
  async listIntakeFacts(caseId: string) {
    void caseId
    return this.intakeFacts
  }
  async listExistingFindings(caseId: string) {
    return this.findings.filter((entry) => entry.case_id === caseId)
  }
  async insertFinding(input: QaFindingInsert): Promise<QaFindingRow> {
    this.counter += 1
    const row: QaFindingRow = {
      id: `finding-${String(this.counter)}`,
      case_id: input.case_id,
      checklist_item_id: input.checklist_item_id ?? null,
      document_id: input.document_id ?? null,
      rule_id: input.rule_id,
      rule_version: input.rule_version,
      severity: input.severity,
      status: input.status ?? "open",
      fingerprint: input.fingerprint,
      title: input.title,
      description: input.description,
      evidence: input.evidence ?? {},
      consultant_note: input.consultant_note ?? null,
      resolved_by: input.resolved_by ?? null,
      resolved_at: input.resolved_at ?? null,
      created_at: "2026-12-20T10:00:00.000Z",
      updated_at: "2026-12-20T10:00:00.000Z",
    }
    this.findings.push(row)
    return row
  }
  async updateFinding(
    id: string,
    patch: QaFindingUpdate
  ): Promise<QaFindingRow> {
    const index = this.findings.findIndex((entry) => entry.id === id)
    if (index < 0) throw new Error("missing finding")
    const current = this.findings[index]
    if (current === undefined) throw new Error("missing finding")
    const next = { ...current, ...patch } as QaFindingRow
    this.findings[index] = next
    return next
  }
  async deleteFinding(id: string) {
    this.findings = this.findings.filter((entry) => entry.id !== id)
  }
  async appendEvent(input: AppendCaseEventInput) {
    this.events.push(input)
  }
}

function fixture() {
  return new MemoryQaStore(
    [
      doc("doc-a", "passport.pdf", "item-1"),
      doc("doc-b", "statement.pdf", "item-2"),
    ],
    [
      item({ id: "item-1", title: "Passport bio page", status: "received" }),
      item({ id: "item-2", title: "Language test result", status: "missing" }),
    ],
    [
      {
        id: "passport-a",
        documentId: "doc-a",
        attributeType: "document_id",
        rawValue: "P1234567",
        calendarSystem: null,
        identifierType: "passport",
        relationshipRole: null,
        relationshipPerson: null,
        sourcePage: 1,
        sourceQuote: "Passport number: P1234567",
        sourceLocatorStatus: "verified",
      },
      {
        id: "name-a",
        documentId: "doc-a",
        attributeType: "name",
        rawValue: "MARYAM RAHIMI",
        calendarSystem: null,
        identifierType: null,
        relationshipRole: null,
        relationshipPerson: null,
        sourcePage: 1,
        sourceQuote: "MARYAM RAHIMI",
        sourceLocatorStatus: "verified",
      },
      {
        id: "name-b",
        documentId: "doc-b",
        attributeType: "name",
        rawValue: "John Smith",
        calendarSystem: null,
        identifierType: null,
        relationshipRole: null,
        relationshipPerson: null,
        sourcePage: 1,
        sourceQuote: "John Smith",
        sourceLocatorStatus: "verified",
      },
    ]
  )
}

const NOW = new Date("2026-12-20T10:00:00.000Z")

describe("runCaseQa", () => {
  it("persists deterministic findings and records an audit event", async () => {
    const store = fixture()
    const summary = await runCaseQa({
      caseId: "case-1",
      actorId: "user-1",
      now: NOW,
      staleFinancialDays: 90,
      store,
    })

    expect(summary).toMatchObject({ findings: 2, warning: 2, critical: 0 })
    expect(store.findings.map((finding) => finding.rule_id).sort()).toEqual([
      "missing_required_item",
      "name_mismatch",
    ])
    expect(store.findings.every((finding) => finding.status === "open")).toBe(
      true
    )
    expect(store.events).toEqual([
      expect.objectContaining({
        caseId: "case-1",
        eventType: "qa_completed",
        actorId: "user-1",
      }),
    ])
  })

  it("preserves consultant resolution status and notes across reruns", async () => {
    const store = fixture()
    await runCaseQa({
      caseId: "case-1",
      actorId: "user-1",
      now: NOW,
      staleFinancialDays: 90,
      store,
    })
    const missing = store.findings.find(
      (finding) => finding.rule_id === "missing_required_item"
    )
    expect(missing).toBeDefined()
    if (missing === undefined) return
    await store.updateFinding(missing.id, {
      status: "resolved",
      consultant_note: "Client will upload the test result tomorrow.",
      resolved_by: "user-1",
      resolved_at: "2026-12-20T10:05:00.000Z",
    })

    await runCaseQa({
      caseId: "case-1",
      actorId: "user-1",
      now: NOW,
      staleFinancialDays: 90,
      store,
    })

    const after = store.findings.find(
      (finding) => finding.rule_id === "missing_required_item"
    )
    expect(after).toMatchObject({
      status: "resolved",
      consultant_note: "Client will upload the test result tomorrow.",
    })
    expect(store.findings).toHaveLength(2)
  })

  it("removes stale open findings when their condition disappears", async () => {
    const store = fixture()
    await runCaseQa({
      caseId: "case-1",
      actorId: "user-1",
      now: NOW,
      staleFinancialDays: 90,
      store,
    })
    const missingItem = store.checklistItems.find(
      (entry) => entry.id === "item-2"
    )
    if (missingItem !== undefined) missingItem.status = "received"

    await runCaseQa({
      caseId: "case-1",
      actorId: "user-1",
      now: NOW,
      staleFinancialDays: 90,
      store,
    })

    expect(store.findings.map((finding) => finding.rule_id)).toEqual([
      "name_mismatch",
    ])
  })

  it("adds source-linked intake-to-document findings when canonical answers conflict", async () => {
    const store = fixture()
    store.intakeFacts = [
      {
        questionKey: "full_name",
        canonicalKey: "full_name",
        value: "Asha Verma",
      },
    ]

    await runCaseQa({
      caseId: "case-1",
      actorId: "user-1",
      now: NOW,
      staleFinancialDays: 90,
      store,
    })

    const finding = store.findings.find(
      (entry) => entry.rule_id === "intake_name_mismatch"
    )
    expect(finding).toBeDefined()
    expect(finding?.evidence).toMatchObject({ questionKey: "full_name" })
  })
})
