import type { Playbook } from "@/lib/playbooks/catalog"
import type {
  ChecklistItemRow,
  DocumentRow,
  IntakeAnswerRow,
  QaFindingRow,
} from "@/lib/supabase/database.types"
import type { MentionWithFacts } from "@/lib/types"

import type { CaseCitation } from "./types"

const MAX_EXCERPT_LENGTH = 600

const ATTRIBUTE_LABELS: Readonly<Record<string, string>> = {
  name: "Full name",
  alias: "Alias",
  dob: "Date of birth",
  document_id: "Document identifier",
  document_expiry: "Document expiry",
  document_date: "Document date",
  signature: "Signature",
  place: "Place",
  relationship: "Relationship",
  other: "Other fact",
}

const CHECKLIST_STATUS_LABELS: Readonly<Record<string, string>> = {
  missing: "Missing",
  received: "Received — awaiting review",
  needs_review: "Needs review",
  approved: "Approved by consultant",
}

function excerpt(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_EXCERPT_LENGTH)
}

function factLabel(attributeType: string, identifierType: string | null): string {
  if (attributeType === "document_id" && identifierType === "passport") {
    return "Passport number"
  }
  if (attributeType === "document_id" && identifierType === "national_id") {
    return "National ID number"
  }
  return ATTRIBUTE_LABELS[attributeType] ?? attributeType.replace(/_/g, " ")
}

export interface BuildCaseSourcesInput {
  readonly playbook: Playbook | null
  readonly answers: readonly IntakeAnswerRow[]
  readonly documents: readonly DocumentRow[]
  readonly mentions: readonly MentionWithFacts[]
  readonly checklistItems: readonly ChecklistItemRow[]
  readonly qaFindings: readonly QaFindingRow[]
}

/**
 * Builds the complete, bounded citation surface for Ask the Case.
 * Every ID here is the only kind of citation a model answer may return.
 */
export function buildCaseSources(
  input: BuildCaseSourcesInput
): CaseCitation[] {
  const sources: CaseCitation[] = []
  const questionByKey = new Map(
    (input.playbook?.questions ?? []).map((question) => [question.key, question] as const)
  )

  for (const answer of input.answers) {
    const question = questionByKey.get(answer.question_key)
    const prompt = question?.prompt ?? answer.question_key.replace(/_/g, " ")
    sources.push({
      id: `intake:${answer.question_key}`,
      kind: "intake_answer",
      label: `Client intake — ${prompt}`,
      excerpt: excerpt(answer.answer_text),
    })
  }

  for (const document of input.documents) {
    const pages =
      document.page_count === null ? "" : `, ${String(document.page_count)} pages`
    const processingNote =
      document.status === "failed" && document.error_message !== null
        ? `. Processing issue: ${document.error_message}`
        : ""
    sources.push({
      id: `document:${document.id}`,
      kind: "document",
      label: `Document — ${document.filename}`,
      excerpt: excerpt(
        `Status: ${document.status}${pages}${processingNote}`
      ),
    })
  }

  for (const mention of input.mentions) {
    for (const fact of mention.facts) {
      const page = fact.source_page === null ? "" : ` (page ${String(fact.source_page)})`
      const quote =
        fact.source_quote === null || fact.source_quote.trim().length === 0
          ? ""
          : ` Source excerpt: "${fact.source_quote}"${page}.`
      sources.push({
        id: `fact:${fact.id}`,
        kind: "document_fact",
        label: `${mention.documentFilename || "Document"} — ${factLabel(fact.attribute_type, fact.identifier_type)}`,
        excerpt: excerpt(`Extracted value: ${fact.raw_value}.${quote}`),
      })
    }
  }

  for (const item of input.checklistItems) {
    const requirement = item.required ? "Required" : "Optional"
    const description =
      item.description === null || item.description.trim().length === 0
        ? ""
        : ` ${item.description}`
    const note =
      item.consultant_note === null || item.consultant_note.trim().length === 0
        ? ""
        : ` Consultant note: ${item.consultant_note}`
    sources.push({
      id: `checklist:${item.id}`,
      kind: "checklist_item",
      label: `Checklist — ${item.title}`,
      excerpt: excerpt(
        `${CHECKLIST_STATUS_LABELS[item.status] ?? item.status}. ${requirement}.${description}${note}`
      ),
    })
  }

  for (const finding of input.qaFindings) {
    const note =
      finding.consultant_note === null || finding.consultant_note.trim().length === 0
        ? ""
        : ` Consultant note: ${finding.consultant_note}`
    sources.push({
      id: `qa:${finding.id}`,
      kind: "qa_finding",
      label: `QA — ${finding.title}`,
      excerpt: excerpt(
        `Severity: ${finding.severity}. Status: ${finding.status}. ${finding.description}${note}`
      ),
    })
  }

  return sources
}
