/**
 * Deterministic packet QA rules (qa_rules_v1).
 *
 * These rules surface review prompts for a consultant. They never decide
 * eligibility, identity, legal sufficiency, or whether an application will be
 * approved. Every finding points back to extracted facts and source pages.
 */

import { QA_RULES_VERSION } from "@/lib/constants"
import {
  compareNames,
  compareRelationships,
  parseDate,
  compareDates,
} from "@/lib/normalization"
import { compareIdentifiers } from "@/lib/normalization/identifiers"
import type {
  AttributeType,
  Json,
  QaSeverity,
} from "@/lib/supabase/database.types"

export interface QaChecklistItemInput {
  readonly id: string
  readonly title: string
  readonly category: string
  readonly required: boolean
  readonly status: string
}

export interface QaDocumentInput {
  readonly id: string
  readonly filename: string
  readonly mimeType: string
  readonly checklistItemId: string | null
  readonly status: string
  readonly errorMessage: string | null
}

export interface QaFactInput {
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

export type QaIntakeCanonicalKey =
  "full_name" | "date_of_birth" | "passport_number" | "passport_expiry"

export interface QaIntakeFactInput {
  readonly questionKey: string
  readonly canonicalKey: QaIntakeCanonicalKey
  readonly value: string
}

export interface QaRuleInput {
  readonly now: Date
  readonly staleFinancialDays: number
  readonly checklistItems: readonly QaChecklistItemInput[]
  readonly documents: readonly QaDocumentInput[]
  readonly facts: readonly QaFactInput[]
  readonly intakeFacts?: readonly QaIntakeFactInput[]
}

export interface QaFindingDraft {
  readonly fingerprint: string
  readonly ruleId: string
  readonly ruleVersion: string
  readonly severity: QaSeverity
  readonly checklistItemId: string | null
  readonly documentId: string | null
  readonly title: string
  readonly description: string
  readonly evidence: Json
}

function jsonValue(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json
}

function pairFingerprint(
  ruleId: string,
  firstId: string,
  secondId: string
): string {
  return `${ruleId}:${[firstId, secondId].sort().join(":")}`
}

function uniqueSourcePages(...pages: readonly (number | null)[]): number[] {
  return [
    ...new Set(pages.filter((page): page is number => page !== null)),
  ].sort((a, b) => a - b)
}

function severityRank(severity: QaSeverity): number {
  if (severity === "critical") return 3
  if (severity === "warning") return 2
  return 1
}

export function buildQaFindings(input: QaRuleInput): QaFindingDraft[] {
  const findings = new Map<string, QaFindingDraft>()
  const documentById = new Map(
    input.documents.map((document) => [document.id, document] as const)
  )
  const itemById = new Map(
    input.checklistItems.map((item) => [item.id, item] as const)
  )
  const factsByDocument = new Map<string, QaFactInput[]>()
  for (const fact of input.facts) {
    const existing = factsByDocument.get(fact.documentId)
    if (existing === undefined) factsByDocument.set(fact.documentId, [fact])
    else existing.push(fact)
  }

  function push(finding: QaFindingDraft): void {
    if (!findings.has(finding.fingerprint))
      findings.set(finding.fingerprint, finding)
  }

  for (const item of input.checklistItems) {
    if (item.required && item.status === "missing") {
      push({
        fingerprint: `missing_required_item:${item.id}`,
        ruleId: "missing_required_item",
        ruleVersion: QA_RULES_VERSION,
        severity: "warning",
        checklistItemId: item.id,
        documentId: null,
        title: `Missing required document: ${item.title}`,
        description:
          "No document has been received for this required checklist item. Follow up with the client and verify the item against current requirements.",
        evidence: jsonValue({
          checklistItemId: item.id,
          itemTitle: item.title,
        }),
      })
    }
  }

  for (const document of input.documents) {
    if (document.status === "failed") {
      push({
        fingerprint: `document_processing_failed:${document.id}`,
        ruleId: "document_processing_failed",
        ruleVersion: QA_RULES_VERSION,
        severity: "critical",
        checklistItemId: document.checklistItemId,
        documentId: document.id,
        title: `Document could not be processed: ${document.filename}`,
        description:
          document.errorMessage ??
          "Processing failed for this file. Replace or review the upload before relying on it.",
        evidence: jsonValue({
          documentId: document.id,
          filename: document.filename,
        }),
      })
    }
  }

  const nameFacts = input.facts.filter((fact) => fact.attributeType === "name")
  for (let i = 0; i < nameFacts.length; i += 1) {
    for (let j = i + 1; j < nameFacts.length; j += 1) {
      const a = nameFacts[i]
      const b = nameFacts[j]
      if (a === undefined || b === undefined || a.documentId === b.documentId)
        continue
      const docA = documentById.get(a.documentId)
      const docB = documentById.get(b.documentId)
      if (docA === undefined || docB === undefined) continue
      const result = compareNames(a.rawValue, b.rawValue)
      if (result.status !== "conflict") continue
      push({
        fingerprint: pairFingerprint("name_mismatch", a.id, b.id),
        ruleId: "name_mismatch",
        ruleVersion: QA_RULES_VERSION,
        severity: "warning",
        checklistItemId: null,
        documentId: a.documentId,
        title: `Name differs between ${docA.filename} and ${docB.filename}`,
        description: `The names "${a.rawValue}" and "${b.rawValue}" could not be reconciled deterministically. Review both source excerpts and confirm whether this is a spelling variant, a different person, or an error.`,
        evidence: jsonValue({
          factIds: [a.id, b.id],
          documentIds: [a.documentId, b.documentId],
          sourcePages: uniqueSourcePages(a.sourcePage, b.sourcePage),
          rawValues: [a.rawValue, b.rawValue],
          comparisonMethod: result.method,
        }),
      })
    }
  }

  const dobFacts = input.facts.filter((fact) => fact.attributeType === "dob")
  for (let i = 0; i < dobFacts.length; i += 1) {
    for (let j = i + 1; j < dobFacts.length; j += 1) {
      const a = dobFacts[i]
      const b = dobFacts[j]
      if (a === undefined || b === undefined || a.documentId === b.documentId)
        continue
      const docA = documentById.get(a.documentId)
      const docB = documentById.get(b.documentId)
      if (docA === undefined || docB === undefined) continue
      const parsedA = parseDate(a.rawValue, a.calendarSystem)
      const parsedB = parseDate(b.rawValue, b.calendarSystem)
      const result = compareDates(parsedA, parsedB)
      if (result.status !== "conflict") continue
      push({
        fingerprint: pairFingerprint("dob_conflict", a.id, b.id),
        ruleId: "dob_conflict",
        ruleVersion: QA_RULES_VERSION,
        severity: "critical",
        checklistItemId: null,
        documentId: a.documentId,
        title: `Date of birth differs between ${docA.filename} and ${docB.filename}`,
        description: `The extracted dates "${a.rawValue}" and "${b.rawValue}" conflict after deterministic calendar normalization. Confirm which source is correct before submission.`,
        evidence: jsonValue({
          factIds: [a.id, b.id],
          documentIds: [a.documentId, b.documentId],
          sourcePages: uniqueSourcePages(a.sourcePage, b.sourcePage),
          rawValues: [a.rawValue, b.rawValue],
          parsedDates: [parsedA.isoDate ?? null, parsedB.isoDate ?? null],
          comparisonMethod: result.method,
        }),
      })
    }
  }

  const identifierFacts = input.facts.filter(
    (fact) => fact.attributeType === "document_id"
  )
  for (let i = 0; i < identifierFacts.length; i += 1) {
    for (let j = i + 1; j < identifierFacts.length; j += 1) {
      const a = identifierFacts[i]
      const b = identifierFacts[j]
      if (a === undefined || b === undefined || a.documentId === b.documentId)
        continue
      const docA = documentById.get(a.documentId)
      const docB = documentById.get(b.documentId)
      if (docA === undefined || docB === undefined) continue
      const result = compareIdentifiers(
        { raw: a.rawValue, identifierType: a.identifierType },
        { raw: b.rawValue, identifierType: b.identifierType }
      )
      if (result.status !== "conflict") continue
      const label =
        a.identifierType === "passport"
          ? "Passport number"
          : a.identifierType === "national_id"
            ? "National ID number"
            : "Document identifier"
      push({
        fingerprint: pairFingerprint(
          "document_identifier_conflict",
          a.id,
          b.id
        ),
        ruleId: "document_identifier_conflict",
        ruleVersion: QA_RULES_VERSION,
        severity: "critical",
        checklistItemId: null,
        documentId: a.documentId,
        title: `${label} differs between ${docA.filename} and ${docB.filename}`,
        description: `The extracted identifiers "${a.rawValue}" and "${b.rawValue}" conflict. Check the source documents for a transcription error, an old document, or a different person.`,
        evidence: jsonValue({
          factIds: [a.id, b.id],
          documentIds: [a.documentId, b.documentId],
          sourcePages: uniqueSourcePages(a.sourcePage, b.sourcePage),
          rawValues: [a.rawValue, b.rawValue],
          identifierType: a.identifierType,
          comparisonMethod: result.method,
        }),
      })
    }
  }

  const relationshipFacts = input.facts.filter(
    (fact) => fact.attributeType === "relationship"
  )
  for (let i = 0; i < relationshipFacts.length; i += 1) {
    for (let j = i + 1; j < relationshipFacts.length; j += 1) {
      const a = relationshipFacts[i]
      const b = relationshipFacts[j]
      if (a === undefined || b === undefined || a.documentId === b.documentId)
        continue
      const docA = documentById.get(a.documentId)
      const docB = documentById.get(b.documentId)
      if (docA === undefined || docB === undefined) continue
      const result = compareRelationships(
        { role: a.relationshipRole, person: a.relationshipPerson },
        { role: b.relationshipRole, person: b.relationshipPerson }
      )
      if (result.status !== "conflict") continue
      push({
        fingerprint: pairFingerprint("relationship_conflict", a.id, b.id),
        ruleId: "relationship_conflict",
        ruleVersion: QA_RULES_VERSION,
        severity: "warning",
        checklistItemId: null,
        documentId: a.documentId,
        title: `Relationship claim differs between ${docA.filename} and ${docB.filename}`,
        description: `The same related person is described as "${a.relationshipRole ?? "other"}" in one document and "${b.relationshipRole ?? "other"}" in another. Ask the client to clarify the discrepancy.`,
        evidence: jsonValue({
          factIds: [a.id, b.id],
          documentIds: [a.documentId, b.documentId],
          sourcePages: uniqueSourcePages(a.sourcePage, b.sourcePage),
          rawValues: [a.rawValue, b.rawValue],
          roles: [a.relationshipRole, b.relationshipRole],
          relatedPerson: a.relationshipPerson,
          comparisonMethod: result.method,
        }),
      })
    }
  }

  const todayIso = input.now.toISOString().slice(0, 10)
  for (const fact of input.facts) {
    const document = documentById.get(fact.documentId)
    if (document === undefined) continue

    if (fact.attributeType === "document_expiry") {
      const parsed = parseDate(fact.rawValue, fact.calendarSystem)
      if (
        parsed.status === "parsed" &&
        parsed.isoDate !== undefined &&
        parsed.isoDate < todayIso
      ) {
        push({
          fingerprint: `document_expired:${fact.id}`,
          ruleId: "document_expired",
          ruleVersion: QA_RULES_VERSION,
          severity: "critical",
          checklistItemId: document.checklistItemId,
          documentId: document.id,
          title: `Document expiry date is in the past: ${document.filename}`,
          description: `The extracted expiry date "${fact.rawValue}" resolves to ${parsed.isoDate}, before the review date ${todayIso}. Verify the source document and current requirements.`,
          evidence: jsonValue({
            factIds: [fact.id],
            documentIds: [document.id],
            sourcePages: uniqueSourcePages(fact.sourcePage),
            rawValue: fact.rawValue,
            normalizedDate: parsed.isoDate,
            reviewDate: todayIso,
          }),
        })
      }
    }

    if (fact.attributeType === "document_date") {
      const item =
        document.checklistItemId === null
          ? undefined
          : itemById.get(document.checklistItemId)
      if (item?.category !== "finance") continue
      const parsed = parseDate(fact.rawValue, fact.calendarSystem)
      if (parsed.status !== "parsed" || parsed.isoDate === undefined) continue
      const ageDays = Math.floor(
        (input.now.getTime() -
          new Date(`${parsed.isoDate}T00:00:00.000Z`).getTime()) /
          (24 * 60 * 60 * 1000)
      )
      if (ageDays <= input.staleFinancialDays) continue
      push({
        fingerprint: `financial_document_stale:${fact.id}`,
        ruleId: "financial_document_stale",
        ruleVersion: QA_RULES_VERSION,
        severity: "warning",
        checklistItemId: item.id,
        documentId: document.id,
        title: `Financial document may be stale: ${document.filename}`,
        description: `The extracted document date "${fact.rawValue}" resolves to ${parsed.isoDate}, about ${String(ageDays)} days before the review date. This exceeds the configured ${String(input.staleFinancialDays)}-day freshness check. Verify current requirements and request a newer document if needed.`,
        evidence: jsonValue({
          factIds: [fact.id],
          documentIds: [document.id],
          sourcePages: uniqueSourcePages(fact.sourcePage),
          rawValue: fact.rawValue,
          normalizedDate: parsed.isoDate,
          ageDays,
          thresholdDays: input.staleFinancialDays,
        }),
      })
    }

    if (fact.attributeType === "signature") {
      const normalized = fact.rawValue.trim().toLowerCase()
      if (
        /(not signed|unsigned|missing signature|signature missing|no signature|signature absent|absent signature)/.test(
          normalized
        )
      ) {
        push({
          fingerprint: `signature_missing:${fact.id}`,
          ruleId: "signature_missing",
          ruleVersion: QA_RULES_VERSION,
          severity: "warning",
          checklistItemId: document.checklistItemId,
          documentId: document.id,
          title: `Signature may be missing: ${document.filename}`,
          description: `Extraction indicates "${fact.rawValue}". Confirm the signature requirement on the original document before submission.`,
          evidence: jsonValue({
            factIds: [fact.id],
            documentIds: [document.id],
            sourcePages: uniqueSourcePages(fact.sourcePage),
            rawValue: fact.rawValue,
          }),
        })
      }
    }
  }

  for (const document of input.documents) {
    if (document.status !== "completed" || document.checklistItemId === null)
      continue
    const item = itemById.get(document.checklistItemId)
    if (item === undefined) continue
    const title = item.title.toLowerCase()
    const documentFacts = factsByDocument.get(document.id) ?? []

    if (
      title.includes("passport") &&
      !documentFacts.some(
        (fact) =>
          fact.attributeType === "document_id" &&
          fact.identifierType === "passport"
      )
    ) {
      push({
        fingerprint: `document_type_mismatch:${document.id}:passport`,
        ruleId: "document_type_mismatch",
        ruleVersion: QA_RULES_VERSION,
        severity: "warning",
        checklistItemId: item.id,
        documentId: document.id,
        title: `Check document type: ${document.filename}`,
        description: `This file is assigned to "${item.title}", but no passport number was extracted. Confirm that the upload matches the checklist item.`,
        evidence: jsonValue({
          documentId: document.id,
          checklistItemId: item.id,
          expected: "passport",
        }),
      })
    }

    if (
      title.includes("photograph") &&
      !document.mimeType.startsWith("image/")
    ) {
      push({
        fingerprint: `document_type_mismatch:${document.id}:photograph`,
        ruleId: "document_type_mismatch",
        ruleVersion: QA_RULES_VERSION,
        severity: "warning",
        checklistItemId: item.id,
        documentId: document.id,
        title: `Check document type: ${document.filename}`,
        description: `This file is assigned to "${item.title}", but the uploaded file is not an image. Confirm that the upload matches the checklist item.`,
        evidence: jsonValue({
          documentId: document.id,
          checklistItemId: item.id,
          expected: "image",
          mimeType: document.mimeType,
        }),
      })
    }
  }

  const placeholderAnswer =
    /^(not\s*(available|applicable|have)|none|unknown|no\s+passport)/i
  const intakeFacts = input.intakeFacts ?? []
  for (const intake of intakeFacts) {
    if (placeholderAnswer.test(intake.value.trim())) continue

    if (intake.canonicalKey === "full_name") {
      for (const fact of nameFacts) {
        const document = documentById.get(fact.documentId)
        if (document === undefined) continue
        const result = compareNames(intake.value, fact.rawValue)
        if (result.status !== "conflict") continue
        push({
          fingerprint: `intake_name_mismatch:${intake.questionKey}:${fact.id}`,
          ruleId: "intake_name_mismatch",
          ruleVersion: QA_RULES_VERSION,
          severity: "warning",
          checklistItemId: document.checklistItemId,
          documentId: document.id,
          title: `Name in intake differs from ${document.filename}`,
          description: `The client's intake answer "${intake.value}" and the document value "${fact.rawValue}" could not be reconciled. Confirm which value is correct.`,
          evidence: jsonValue({
            questionKey: intake.questionKey,
            factIds: [fact.id],
            documentIds: [document.id],
            sourcePages: uniqueSourcePages(fact.sourcePage),
            rawValues: [intake.value, fact.rawValue],
            comparisonMethod: result.method,
          }),
        })
      }
    }

    if (intake.canonicalKey === "date_of_birth") {
      const parsedIntake = parseDate(intake.value, "gregorian")
      for (const fact of dobFacts) {
        const document = documentById.get(fact.documentId)
        if (document === undefined) continue
        const parsedDocument = parseDate(fact.rawValue, fact.calendarSystem)
        const result = compareDates(parsedIntake, parsedDocument)
        if (result.status !== "conflict") continue
        push({
          fingerprint: `intake_dob_conflict:${intake.questionKey}:${fact.id}`,
          ruleId: "intake_dob_conflict",
          ruleVersion: QA_RULES_VERSION,
          severity: "critical",
          checklistItemId: document.checklistItemId,
          documentId: document.id,
          title: `Date of birth in intake differs from ${document.filename}`,
          description: `The client reported "${intake.value}", while the document shows "${fact.rawValue}". Confirm the discrepancy before submission.`,
          evidence: jsonValue({
            questionKey: intake.questionKey,
            factIds: [fact.id],
            documentIds: [document.id],
            sourcePages: uniqueSourcePages(fact.sourcePage),
            rawValues: [intake.value, fact.rawValue],
            parsedDates: [
              parsedIntake.isoDate ?? null,
              parsedDocument.isoDate ?? null,
            ],
            comparisonMethod: result.method,
          }),
        })
      }
    }

    if (intake.canonicalKey === "passport_number") {
      for (const fact of identifierFacts) {
        if (fact.identifierType !== "passport") continue
        const document = documentById.get(fact.documentId)
        if (document === undefined) continue
        const result = compareIdentifiers(
          { raw: intake.value, identifierType: "passport" },
          { raw: fact.rawValue, identifierType: fact.identifierType }
        )
        if (result.status !== "conflict") continue
        push({
          fingerprint: `intake_passport_conflict:${intake.questionKey}:${fact.id}`,
          ruleId: "intake_passport_conflict",
          ruleVersion: QA_RULES_VERSION,
          severity: "critical",
          checklistItemId: document.checklistItemId,
          documentId: document.id,
          title: `Passport number in intake differs from ${document.filename}`,
          description: `The client reported passport number "${intake.value}", while the document shows "${fact.rawValue}". Check for a typo or a different passport.`,
          evidence: jsonValue({
            questionKey: intake.questionKey,
            factIds: [fact.id],
            documentIds: [document.id],
            sourcePages: uniqueSourcePages(fact.sourcePage),
            rawValues: [intake.value, fact.rawValue],
            comparisonMethod: result.method,
          }),
        })
      }
    }

    if (intake.canonicalKey === "passport_expiry") {
      const parsedIntake = parseDate(intake.value, "gregorian")
      for (const fact of input.facts) {
        if (fact.attributeType !== "document_expiry") continue
        const document = documentById.get(fact.documentId)
        if (document === undefined) continue
        const parsedDocument = parseDate(fact.rawValue, fact.calendarSystem)
        const result = compareDates(parsedIntake, parsedDocument)
        if (result.status !== "conflict") continue
        push({
          fingerprint: `intake_passport_expiry_conflict:${intake.questionKey}:${fact.id}`,
          ruleId: "intake_passport_expiry_conflict",
          ruleVersion: QA_RULES_VERSION,
          severity: "warning",
          checklistItemId: document.checklistItemId,
          documentId: document.id,
          title: `Passport expiry in intake differs from ${document.filename}`,
          description: `The client reported expiry "${intake.value}", while the document shows "${fact.rawValue}". Confirm the correct expiry date.`,
          evidence: jsonValue({
            questionKey: intake.questionKey,
            factIds: [fact.id],
            documentIds: [document.id],
            sourcePages: uniqueSourcePages(fact.sourcePage),
            rawValues: [intake.value, fact.rawValue],
            parsedDates: [
              parsedIntake.isoDate ?? null,
              parsedDocument.isoDate ?? null,
            ],
            comparisonMethod: result.method,
          }),
        })
      }
    }
  }

  return [...findings.values()].sort(
    (a, b) =>
      severityRank(b.severity) - severityRank(a.severity) ||
      a.ruleId.localeCompare(b.ruleId) ||
      a.fingerprint.localeCompare(b.fingerprint)
  )
}
