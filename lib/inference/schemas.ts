/**
 * Extraction contract (`extraction_schema_v1`): the JSON Schema sent to
 * Fireworks as `response_format`, a tolerant Zod parser for the returned JSON,
 * and server-side post-validation.
 *
 * The JSON Schema is strict (it is the instruction to the model). The Zod layer
 * is deliberately liberal: models occasionally emit `null` for optional fields,
 * numeric strings, or near-synonym labels (e.g. "date_of_birth"). Those are
 * coerced deterministically instead of failing an entire document, while
 * structural violations still raise `MODEL_SCHEMA_INVALID`.
 *
 * Post-validation enforces the provenance rules (TDD §8.4): out-of-range pages
 * and empty quotes downgrade a fact to `unavailable` (it is stored, but is not
 * evidence-grade and will not be used as strong evidence by reconciliation).
 */

import { z } from "zod"

import {
  EXPLANATION_SCHEMA_VERSION,
  EXTRACTION_SCHEMA_VERSION,
  MAX_FACTS_PER_MENTION,
  MAX_MENTIONS_PER_DOCUMENT,
} from "@/lib/constants"
import { AppError } from "@/lib/errors"
import type { PreparedPageKind } from "@/lib/ingestion/types"
import type {
  AmbiguityStatus,
  AttributeType,
  MentionExtractionStatus,
  SourceLocatorStatus,
} from "@/lib/supabase/database.types"

// ---------------------------------------------------------------------------
// JSON Schema for Fireworks `response_format` (strict contract for the model)
// ---------------------------------------------------------------------------

export const EXTRACTION_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["document_id", "people"],
  properties: {
    document_id: { type: "string" },
    people: {
      type: "array",
      maxItems: MAX_MENTIONS_PER_DOCUMENT,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["mention_key", "extraction_status", "facts"],
        properties: {
          mention_key: { type: "string" },
          role_in_document: { type: "string" },
          display_name: { type: "string" },
          extraction_status: { enum: ["complete", "partial", "ambiguous"] },
          facts: {
            type: "array",
            maxItems: MAX_FACTS_PER_MENTION,
            items: {
              type: "object",
              additionalProperties: false,
              required: [
                "attribute_type",
                "raw_value",
                "source_page",
                "source_quote",
                "source_locator_status",
              ],
              properties: {
                attribute_type: {
                  enum: [
                    "name",
                    "alias",
                    "dob",
                    "document_id",
                    "document_expiry",
                    "document_date",
                    "signature",
                    "place",
                    "relationship",
                    "other",
                  ],
                },
                raw_value: { type: "string" },
                source_page: { type: "integer" },
                source_quote: { type: "string" },
                source_locator_status: {
                  enum: ["verified", "approximate", "unavailable"],
                },
                ambiguity_status: {
                  enum: ["none", "ambiguous", "partial", "not_found"],
                },
                calendar_system: { enum: ["gregorian", "jalali", "unknown"] },
                identifier_type: { enum: ["passport", "national_id", "other"] },
                relationship_role: {
                  enum: [
                    "father",
                    "mother",
                    "spouse",
                    "child",
                    "sibling",
                    "other",
                  ],
                },
                relationship_person: { type: "string" },
              },
            },
          },
        },
      },
    },
  },
}

// ---------------------------------------------------------------------------
// Tolerant Zod parser (accepts minor model drift; structure is still required)
// ---------------------------------------------------------------------------

export const extractionFactSchema = z.object({
  attribute_type: z.string(),
  raw_value: z.union([z.string(), z.number()]).nullable().optional(),
  source_page: z.union([z.number(), z.string()]).nullable().optional(),
  source_quote: z.string().nullable().optional(),
  source_locator_status: z.string().nullable().optional(),
  ambiguity_status: z.string().nullable().optional(),
  calendar_system: z.string().nullable().optional(),
  identifier_type: z.string().nullable().optional(),
  relationship_role: z.string().nullable().optional(),
  relationship_person: z.string().nullable().optional(),
})

export const extractionPersonSchema = z.object({
  mention_key: z.string().nullable().optional(),
  role_in_document: z.string().nullable().optional(),
  display_name: z.string().nullable().optional(),
  extraction_status: z.string().nullable().optional(),
  facts: z
    .array(extractionFactSchema)
    .max(MAX_FACTS_PER_MENTION * 2)
    .nullable()
    .optional(),
})

export const extractionResultSchema = z.object({
  document_id: z.string(),
  people: z
    .array(extractionPersonSchema)
    .max(MAX_MENTIONS_PER_DOCUMENT)
    .nullable()
    .optional(),
})

export type RawExtractionResult = z.infer<typeof extractionResultSchema>

// ---------------------------------------------------------------------------
// Coercion helpers (label synonyms + null tolerance)
// ---------------------------------------------------------------------------

const ATTRIBUTE_TYPE_SYNONYMS: Readonly<Record<string, AttributeType>> = {
  name: "name",
  full_name: "name",
  fullname: "name",
  given_name: "name",
  given_names: "name",
  surname: "name",
  alias: "alias",
  aliases: "alias",
  other_name: "alias",
  other_names: "alias",
  alternate_name: "alias",
  alternative_spelling: "alias",
  spelling_variant: "alias",
  dob: "dob",
  date_of_birth: "dob",
  birth_date: "dob",
  birthdate: "dob",
  document_id: "document_id",
  document_number: "document_id",
  document_no: "document_id",
  passport: "document_id",
  passport_number: "document_id",
  passport_no: "document_id",
  id_number: "document_id",
  identifier: "document_id",
  national_id: "document_id",
  national_id_number: "document_id",
  tazkira: "document_id",
  document_expiry: "document_expiry",
  expiry_date: "document_expiry",
  passport_expiry: "document_expiry",
  passport_expiry_date: "document_expiry",
  date_of_expiry: "document_expiry",
  valid_until: "document_expiry",
  expiry: "document_expiry",
  document_date: "document_date",
  issue_date: "document_date",
  date_of_issue: "document_date",
  statement_date: "document_date",
  document_issued: "document_date",
  signature: "signature",
  signature_status: "signature",
  signature_present: "signature",
  signed_status: "signature",
  place: "place",
  place_of_birth: "place",
  birth_place: "place",
  location: "place",
  country_of_birth: "place",
  relationship: "relationship",
  family_relationship: "relationship",
  relationship_claim: "relationship",
  relation: "relationship",
  other: "other",
}

function normalizeLabel(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
}

function coerceAttributeType(value: string): AttributeType {
  return ATTRIBUTE_TYPE_SYNONYMS[normalizeLabel(value)] ?? "other"
}

function coerceExtractionStatus(
  value: string | null | undefined
): MentionExtractionStatus {
  if (value === null || value === undefined) return "complete"
  const label = normalizeLabel(value)
  if (label === "complete" || label === "partial" || label === "ambiguous")
    return label
  return "partial"
}

function coerceAmbiguityStatus(
  value: string | null | undefined
): AmbiguityStatus {
  if (value === null || value === undefined) return "none"
  const label = normalizeLabel(value)
  if (
    label === "none" ||
    label === "ambiguous" ||
    label === "partial" ||
    label === "not_found"
  ) {
    return label
  }
  return "none"
}

function coerceCalendarSystem(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null
  const label = normalizeLabel(value)
  if (label === "gregorian" || label === "jalali" || label === "unknown")
    return label
  if (
    label === "solar_hijri" ||
    label === "persian" ||
    label === "shamsi" ||
    label === "hijri_shamsi"
  ) {
    return "jalali"
  }
  return "unknown"
}

function coerceIdentifierType(
  value: string | null | undefined,
  attributeType: AttributeType
): string | null {
  if (attributeType !== "document_id") return null
  if (value === null || value === undefined) return "other"
  const label = normalizeLabel(value)
  if (
    label === "passport" ||
    label === "passport_number" ||
    label === "travel_document"
  ) {
    return "passport"
  }
  if (
    label === "national_id" ||
    label === "national_id_number" ||
    label === "tazkira"
  ) {
    return "national_id"
  }
  return "other"
}

function coerceRelationshipRole(
  value: string | null | undefined,
  attributeType: AttributeType
): string | null {
  if (attributeType !== "relationship") return null
  if (value === null || value === undefined) return "other"
  const label = normalizeLabel(value)
  if (label === "father" || label === "dad") return "father"
  if (label === "mother" || label === "mom") return "mother"
  if (label === "spouse" || label === "husband" || label === "wife")
    return "spouse"
  if (label === "child" || label === "son" || label === "daughter")
    return "child"
  if (label === "sibling" || label === "brother" || label === "sister")
    return "sibling"
  return "other"
}

function coerceSourcePage(
  value: number | string | null | undefined,
  pageCount: number
): number | null {
  let numeric: number | null = null
  if (typeof value === "number") {
    numeric = value
  } else if (typeof value === "string") {
    const trimmed = value.trim()
    if (/^\d+$/.test(trimmed)) numeric = Number(trimmed)
  }
  if (numeric === null || !Number.isInteger(numeric)) return null
  return numeric >= 1 && numeric <= pageCount ? numeric : null
}

function coerceRawValue(value: string | number | null | undefined): string {
  if (typeof value === "string") return value.trim()
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  return ""
}

function normalizeOptionalText(
  value: string | null | undefined,
  maxLength: number
): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (trimmed.length === 0) return null
  return trimmed.slice(0, maxLength)
}

function uniqueMentionKey(
  base: string | null | undefined,
  usedKeys: Set<string>,
  fallback: string
): string {
  const trimmed = (base ?? "").trim()
  const candidate = trimmed.length > 0 ? trimmed.slice(0, 40) : fallback
  if (!usedKeys.has(candidate)) {
    usedKeys.add(candidate)
    return candidate
  }
  let suffix = 2
  while (usedKeys.has(`${candidate}_${suffix}`)) suffix += 1
  const unique = `${candidate}_${suffix}`
  usedKeys.add(unique)
  return unique
}

// ---------------------------------------------------------------------------
// Validated (post-processed) extraction types
// ---------------------------------------------------------------------------

export interface ValidatedFact {
  readonly attributeType: AttributeType
  readonly rawValue: string
  readonly sourcePage: number | null
  readonly sourceQuote: string | null
  readonly sourceLocatorStatus: SourceLocatorStatus
  readonly ambiguityStatus: AmbiguityStatus
  readonly calendarSystem: string | null
  readonly identifierType: string | null
  readonly relationshipRole: string | null
  readonly relationshipPerson: string | null
  /** True when the fact has a raw value, valid page, non-empty quote and a usable locator. */
  readonly evidenceGrade: boolean
}

export interface ValidatedMention {
  readonly mentionKey: string
  readonly roleInDocument: string | null
  readonly displayName: string | null
  readonly extractionStatus: MentionExtractionStatus
  readonly facts: readonly ValidatedFact[]
}

function mentionRank(mention: ValidatedMention): number {
  const evidenceFacts = mention.facts.filter(
    (fact) => fact.evidenceGrade
  ).length
  const hasName = mention.facts.some((fact) => fact.attributeType === "name")
    ? 1
    : 0
  return evidenceFacts * 2 + hasName
}

/**
 * Deterministic primary-subject guard.
 *
 * Each MVP document is about one primary subject. Models occasionally emit
 * extra person entries for relatives, witnesses or attestors; this guard keeps
 * only the subject mention: most evidence-grade facts first, then a primary
 * `name` fact, then the earliest entry.
 */
export function selectPrimaryMention(
  mentions: readonly ValidatedMention[]
): ValidatedMention | null {
  const first = mentions[0]
  if (first === undefined) return null

  let best = first
  let bestRank = mentionRank(best)
  for (const mention of mentions.slice(1)) {
    const rank = mentionRank(mention)
    if (rank > bestRank) {
      best = mention
      bestRank = rank
    }
  }
  return best
}

export interface ValidatedExtraction {
  readonly documentId: string
  readonly mentions: readonly ValidatedMention[]
  readonly modelId: string
}

export interface PostValidateContext {
  readonly documentId: string
  readonly pageCount: number
  readonly modelId: string
  /**
   * Kind of each prepared page (index 0 = page 1). Image pages always yield
   * `approximate` source locators: a model transcription cannot be verified
   * against a text layer (TDD §8.3).
   */
  readonly pageKinds?: readonly PreparedPageKind[]
}

/**
 * Validates raw model output and applies provenance post-processing.
 * Throws `MODEL_SCHEMA_INVALID` (with the failing paths as details) or
 * `MODEL_DOCUMENT_ID_MISMATCH` on contract violations.
 */
export function postValidateExtraction(
  raw: unknown,
  context: PostValidateContext
): ValidatedExtraction {
  const parsed = extractionResultSchema.safeParse(raw)
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 8).map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }))
    const first = issues[0]
    const hint =
      first !== undefined
        ? ` (${first.path.length > 0 ? first.path : "root"}: ${first.message})`
        : ""
    // Diagnostic only: paths and Zod messages — never model output or document text.
    console.error(
      "[extraction] schema validation failed",
      JSON.stringify({ documentId: context.documentId, issues })
    )
    throw new AppError("MODEL_SCHEMA_INVALID", {
      message: `The model response did not match the required schema${hint}.`,
      details: { issues },
    })
  }

  const result = parsed.data
  if (result.document_id !== context.documentId) {
    throw new AppError("MODEL_DOCUMENT_ID_MISMATCH", {
      details: { expected: context.documentId, received: result.document_id },
    })
  }

  const usedKeys = new Set<string>()
  const mentions: ValidatedMention[] = (result.people ?? []).map(
    (person, personIndex) => {
      const mentionKey = uniqueMentionKey(
        person.mention_key,
        usedKeys,
        `p${String(personIndex + 1)}`
      )

      const facts: ValidatedFact[] = []
      for (const fact of person.facts ?? []) {
        const rawValue = coerceRawValue(fact.raw_value).slice(0, 300)
        if (rawValue.length === 0) continue

        const sourcePage = coerceSourcePage(fact.source_page, context.pageCount)
        const quote = normalizeOptionalText(fact.source_quote ?? null, 500)

        let sourceLocatorStatus: SourceLocatorStatus = "unavailable"
        if (sourcePage !== null && quote !== null) {
          const label =
            fact.source_locator_status === null ||
            fact.source_locator_status === undefined
              ? "unavailable"
              : normalizeLabel(fact.source_locator_status)
          if (label === "verified" || label === "approximate")
            sourceLocatorStatus = label
          // Image/scan pages can never be "verified" against a text layer.
          if (context.pageKinds?.[sourcePage - 1] === "image")
            sourceLocatorStatus = "approximate"
        }

        const attributeType = coerceAttributeType(fact.attribute_type)
        const identifierType = coerceIdentifierType(
          fact.identifier_type,
          attributeType
        )
        const relationshipRole = coerceRelationshipRole(
          fact.relationship_role,
          attributeType
        )
        const relationshipPerson =
          attributeType === "relationship"
            ? normalizeOptionalText(fact.relationship_person ?? null, 200)
            : null

        facts.push({
          attributeType,
          rawValue,
          sourcePage,
          sourceQuote: quote,
          sourceLocatorStatus,
          ambiguityStatus: coerceAmbiguityStatus(fact.ambiguity_status),
          calendarSystem: coerceCalendarSystem(fact.calendar_system),
          identifierType,
          relationshipRole,
          relationshipPerson,
          evidenceGrade: sourceLocatorStatus !== "unavailable",
        })
      }

      return {
        mentionKey,
        roleInDocument: normalizeOptionalText(person.role_in_document, 120),
        displayName: normalizeOptionalText(person.display_name, 200),
        extractionStatus: coerceExtractionStatus(person.extraction_status),
        facts,
      }
    }
  )

  const primaryMention = selectPrimaryMention(mentions)
  if (mentions.length > 1) {
    // Diagnostics only: counts and keys — never document text.
    console.info(
      "[extraction] selected primary mention",
      JSON.stringify({
        documentId: context.documentId,
        kept: primaryMention?.mentionKey ?? null,
        droppedCount: mentions.length - 1,
      })
    )
  }

  return {
    documentId: context.documentId,
    mentions: primaryMention === null ? [] : [primaryMention],
    modelId: context.modelId,
  }
}

// ---------------------------------------------------------------------------
// Explanation contract (`explanation_schema_v1`)
// ---------------------------------------------------------------------------

export const EXPLANATION_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: [
    "summary",
    "supporting_fact_ids",
    "conflicting_fact_ids",
    "unresolved_questions",
    "explanation",
  ],
  properties: {
    summary: { type: "string" },
    supporting_fact_ids: { type: "array", items: { type: "string" } },
    conflicting_fact_ids: { type: "array", items: { type: "string" } },
    unresolved_questions: { type: "array", items: { type: "string" } },
    explanation: { type: "string" },
  },
}

export const explanationResultSchema = z.object({
  summary: z.string(),
  supporting_fact_ids: z.array(z.string()).nullable().optional(),
  conflicting_fact_ids: z.array(z.string()).nullable().optional(),
  unresolved_questions: z.array(z.string()).nullable().optional(),
  explanation: z.string(),
})

export type RawExplanationResult = z.infer<typeof explanationResultSchema>

export { EXTRACTION_SCHEMA_VERSION, EXPLANATION_SCHEMA_VERSION }

// ---------------------------------------------------------------------------
// Adversarial cross-examination contract (`cross_examination_schema_v1`)
// ---------------------------------------------------------------------------

export const CROSS_EXAMINATION_SCHEMA_VERSION =
  "cross_examination_schema_v1" as const

export const CROSS_EXAMINATION_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "fact_ids"],
  properties: {
    summary: { type: "string", minLength: 1, maxLength: 600 },
    fact_ids: {
      type: "array",
      items: { type: "string" },
      minItems: 1,
      uniqueItems: true,
    },
  },
}

export const crossExaminationArgumentSchema = z
  .object({
    summary: z.string().min(1).max(600),
    fact_ids: z.array(z.string().min(1)).min(1),
  })
  .strict()

export type RawCrossExaminationArgument = z.infer<
  typeof crossExaminationArgumentSchema
>

// ---------------------------------------------------------------------------
// Intake summary contract (`intake_summary_schema_v1`)
// ---------------------------------------------------------------------------

export const INTAKE_SUMMARY_SCHEMA_VERSION = "intake_summary_schema_v1" as const

export const INTAKE_SUMMARY_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: [
    "overview",
    "key_facts",
    "follow_up_questions",
    "cited_question_keys",
  ],
  properties: {
    overview: { type: "string", minLength: 1, maxLength: 700 },
    key_facts: {
      type: "array",
      minItems: 1,
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "value", "question_keys"],
        properties: {
          label: { type: "string", minLength: 1, maxLength: 80 },
          value: { type: "string", minLength: 1, maxLength: 240 },
          question_keys: {
            type: "array",
            minItems: 1,
            maxItems: 3,
            items: { type: "string" },
          },
        },
      },
    },
    follow_up_questions: {
      type: "array",
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "reason", "question_keys"],
        properties: {
          question: { type: "string", minLength: 1, maxLength: 300 },
          reason: { type: "string", minLength: 1, maxLength: 300 },
          question_keys: {
            type: "array",
            minItems: 1,
            maxItems: 3,
            items: { type: "string" },
          },
        },
      },
    },
    cited_question_keys: {
      type: "array",
      minItems: 1,
      maxItems: 20,
      items: { type: "string" },
    },
  },
}


// ---------------------------------------------------------------------------
// Smart Document Sorter (`document_sort_schema_v1`)
// ---------------------------------------------------------------------------

export const DOCUMENT_SORT_SCHEMA_VERSION = "document_sort_schema_v1" as const

export const DOCUMENT_SORT_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["checklist_item_id", "confidence", "document_type", "reason"],
  properties: {
    checklist_item_id: { type: "string" },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    document_type: { type: "string" },
    reason: { type: "string", maxLength: 300 },
  },
}


// ---------------------------------------------------------------------------
// Ask the Case (`case_answer_schema_v1`)
// ---------------------------------------------------------------------------

export const CASE_ANSWER_SCHEMA_VERSION = "case_answer_schema_v1" as const

export const CASE_ANSWER_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["status", "answer", "citation_ids"],
  properties: {
    status: { enum: ["answered", "insufficient_evidence"] },
    answer: { type: "string", minLength: 1, maxLength: 1200 },
    citation_ids: {
      type: "array",
      maxItems: 8,
      items: { type: "string" },
    },
  },
}


// ---------------------------------------------------------------------------
// Adaptive intake follow-ups (`intake_follow_up_schema_v1`)
// ---------------------------------------------------------------------------

export const INTAKE_FOLLOW_UP_SCHEMA_VERSION =
  "intake_follow_up_schema_v1" as const

export const INTAKE_FOLLOW_UP_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["follow_ups", "cited_question_keys"],
  properties: {
    follow_ups: {
      type: "array",
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "reason", "question_keys"],
        properties: {
          question: { type: "string", minLength: 1, maxLength: 300 },
          reason: { type: "string", minLength: 1, maxLength: 300 },
          question_keys: {
            type: "array",
            minItems: 1,
            maxItems: 2,
            items: { type: "string" },
          },
        },
      },
    },
    cited_question_keys: {
      type: "array",
      maxItems: 10,
      items: { type: "string" },
    },
  },
}


// ---------------------------------------------------------------------------
// Pre-submission Red Team (`red_team_argument_schema_v1`)
// ---------------------------------------------------------------------------

export const RED_TEAM_ARGUMENT_SCHEMA_VERSION =
  "red_team_argument_schema_v1" as const

export const RED_TEAM_ARGUMENT_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "citation_ids"],
  properties: {
    summary: { type: "string", minLength: 1, maxLength: 600 },
    citation_ids: {
      type: "array",
      maxItems: 8,
      items: { type: "string" },
    },
  },
}
