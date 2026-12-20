import {
  compareDates,
  compareNames,
  parseDate,
} from "@/lib/normalization"
import { compareIdentifiers } from "@/lib/normalization/identifiers"
import type {
  AttributeType,
  ComparisonStatus,
} from "@/lib/supabase/database.types"
import type { Playbook } from "@/lib/playbooks/catalog"

export interface EvidenceMatrixAnswer {
  readonly question_key: string
  readonly answer_text: string
}

export interface EvidenceMatrixDocument {
  readonly id: string
  readonly filename: string
}

export interface EvidenceMatrixFact {
  readonly id: string
  readonly documentId: string
  readonly attributeType: AttributeType
  readonly rawValue: string
  readonly calendarSystem: string | null
  readonly identifierType: string | null
  readonly relationshipRole: string | null
  readonly relationshipPerson: string | null
  readonly sourcePage: number | null
  readonly sourceQuote: string | null
  readonly sourceLocatorStatus: string
}

export interface EvidenceMatrixCell {
  readonly documentId: string
  readonly factId: string
  readonly value: string
  readonly status: ComparisonStatus
  readonly method: string
  readonly sourcePage: number | null
  readonly sourceQuote: string | null
}

export interface EvidenceMatrixRow {
  readonly key: string
  readonly label: string
  readonly questionKey: string
  readonly intake: { readonly questionKey: string; readonly value: string } | null
  readonly cells: readonly EvidenceMatrixCell[]
  readonly status: ComparisonStatus
}

export interface EvidenceMatrix {
  readonly documents: readonly EvidenceMatrixDocument[]
  readonly rows: readonly EvidenceMatrixRow[]
}

interface AttributeDefinition {
  readonly key: string
  readonly label: string
  readonly canonicalKey: string
  readonly factMatches: (fact: EvidenceMatrixFact) => boolean
  readonly compare: (
    answer: string,
    fact: EvidenceMatrixFact
  ) => { readonly status: ComparisonStatus; readonly method: string }
}

const ATTRIBUTE_DEFINITIONS: readonly AttributeDefinition[] = [
  {
    key: "full_name",
    label: "Full name",
    canonicalKey: "full_name",
    factMatches: (fact) => fact.attributeType === "name",
    compare: (answer, fact) => {
      const result = compareNames(answer, fact.rawValue)
      return { status: result.status, method: result.method }
    },
  },
  {
    key: "date_of_birth",
    label: "Date of birth",
    canonicalKey: "date_of_birth",
    factMatches: (fact) => fact.attributeType === "dob",
    compare: (answer, fact) => {
      const result = compareDates(
        parseDate(answer, "gregorian"),
        parseDate(fact.rawValue, fact.calendarSystem)
      )
      return { status: result.status, method: result.method }
    },
  },
  {
    key: "passport_number",
    label: "Passport number",
    canonicalKey: "passport_number",
    factMatches: (fact) =>
      fact.attributeType === "document_id" &&
      fact.identifierType === "passport",
    compare: (answer, fact) => {
      const result = compareIdentifiers(
        { raw: answer, identifierType: "passport" },
        { raw: fact.rawValue, identifierType: fact.identifierType }
      )
      return { status: result.status, method: result.method }
    },
  },
  {
    key: "passport_expiry",
    label: "Passport expiry",
    canonicalKey: "passport_expiry",
    factMatches: (fact) => fact.attributeType === "document_expiry",
    compare: (answer, fact) => {
      const result = compareDates(
        parseDate(answer, "gregorian"),
        parseDate(fact.rawValue, fact.calendarSystem)
      )
      return { status: result.status, method: result.method }
    },
  },
]

function aggregateStatus(cells: readonly EvidenceMatrixCell[]): ComparisonStatus {
  if (cells.length === 0) return "missing"
  if (cells.some((cell) => cell.status === "conflict")) return "conflict"
  if (cells.some((cell) => cell.status === "possible_equivalent")) {
    return "possible_equivalent"
  }
  if (cells.some((cell) => cell.status === "not_comparable")) {
    return "not_comparable"
  }
  return "agree"
}

export function buildEvidenceMatrix(params: {
  readonly playbook: Playbook
  readonly answers: readonly EvidenceMatrixAnswer[]
  readonly documents: readonly EvidenceMatrixDocument[]
  readonly facts: readonly EvidenceMatrixFact[]
}): EvidenceMatrix {
  const answerByKey = new Map(
    params.answers.map((answer) => [answer.question_key, answer.answer_text] as const)
  )
  const usedDocumentIds = new Set<string>()
  const rows: EvidenceMatrixRow[] = []

  for (const definition of ATTRIBUTE_DEFINITIONS) {
    const question = params.playbook.questions.find(
      (candidate) => candidate.canonicalKey === definition.canonicalKey
    )
    if (question === undefined) continue
    const answer = (answerByKey.get(question.key) ?? "").trim()
    const matchingFacts = params.facts.filter(definition.factMatches)
    const cells: EvidenceMatrixCell[] = []
    for (const fact of matchingFacts) {
      usedDocumentIds.add(fact.documentId)
      if (answer.length === 0) {
        cells.push({
          documentId: fact.documentId,
          factId: fact.id,
          value: fact.rawValue,
          status: "not_comparable",
          method: "intake_answer_missing",
          sourcePage: fact.sourcePage,
          sourceQuote: fact.sourceQuote,
        })
        continue
      }
      const comparison = definition.compare(answer, fact)
      cells.push({
        documentId: fact.documentId,
        factId: fact.id,
        value: fact.rawValue,
        status: comparison.status,
        method: comparison.method,
        sourcePage: fact.sourcePage,
        sourceQuote: fact.sourceQuote,
      })
    }

    rows.push({
      key: definition.key,
      label: definition.label,
      questionKey: question.key,
      intake:
        answer.length > 0
          ? { questionKey: question.key, value: answer }
          : null,
      cells,
      status:
        answer.length === 0
          ? "not_comparable"
          : aggregateStatus(cells),
    })
  }

  return {
    documents: params.documents.filter((document) =>
      usedDocumentIds.has(document.id)
    ),
    rows,
  }
}
