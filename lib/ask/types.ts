export const CASE_SOURCE_KINDS = [
  "intake_answer",
  "document",
  "document_fact",
  "checklist_item",
  "qa_finding",
] as const

export type CaseSourceKind = (typeof CASE_SOURCE_KINDS)[number]

/** A source snapshot shown to the model and returned with a grounded answer. */
export interface CaseCitation {
  readonly id: string
  readonly kind: CaseSourceKind
  readonly label: string
  readonly excerpt: string
}

export type CaseAnswerStatus = "answered" | "insufficient_evidence"
export type AskCaseStatus = CaseAnswerStatus | "rejected" | "not_generated"
