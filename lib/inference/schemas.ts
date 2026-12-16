/**
 * Extraction contract (`extraction_schema_v1`): Zod validation for model output,
 * the JSON Schema sent as `response_format`, and server-side post-validation.
 *
 * Post-validation enforces the provenance rules (TDD §8.4): out-of-range pages
 * and empty quotes downgrade a fact to `unavailable` (it is stored, but is not
 * evidence-grade and will not be used as strong evidence by reconciliation).
 */

import { z } from "zod";

import {
  EXTRACTION_SCHEMA_VERSION,
  MAX_FACTS_PER_MENTION,
  MAX_MENTIONS_PER_DOCUMENT,
} from "@/lib/constants";
import { AppError } from "@/lib/errors";
import type {
  AmbiguityStatus,
  AttributeType,
  MentionExtractionStatus,
  SourceLocatorStatus,
} from "@/lib/supabase/database.types";

// ---------------------------------------------------------------------------
// Zod schemas (tolerant of optional/nullable model fields)
// ---------------------------------------------------------------------------

export const attributeTypeSchema = z.enum([
  "name",
  "alias",
  "dob",
  "document_id",
  "place",
  "relationship",
  "other",
]);

export const mentionExtractionStatusSchema = z.enum(["complete", "partial", "ambiguous"]);
export const sourceLocatorStatusSchema = z.enum(["verified", "approximate", "unavailable"]);
export const ambiguityStatusSchema = z.enum(["none", "ambiguous", "partial", "not_found"]);
export const calendarSystemSchema = z.enum(["gregorian", "jalali", "unknown"]);
export const identifierTypeSchema = z.enum(["passport", "national_id", "other"]);
export const relationshipRoleSchema = z.enum([
  "father",
  "mother",
  "spouse",
  "child",
  "sibling",
  "other",
]);

export const extractionFactSchema = z.object({
  attribute_type: attributeTypeSchema,
  raw_value: z.string(),
  source_page: z.number().int(),
  source_quote: z.string().nullable(),
  source_locator_status: sourceLocatorStatusSchema,
  ambiguity_status: ambiguityStatusSchema.optional(),
  calendar_system: calendarSystemSchema.nullable().optional(),
  identifier_type: identifierTypeSchema.nullable().optional(),
  relationship_role: relationshipRoleSchema.nullable().optional(),
  relationship_person: z.string().nullable().optional(),
});

export const extractionPersonSchema = z.object({
  mention_key: z.string().min(1).max(40),
  role_in_document: z.string().max(120).nullable().optional(),
  display_name: z.string().max(200).nullable().optional(),
  extraction_status: mentionExtractionStatusSchema,
  facts: z.array(extractionFactSchema).max(MAX_FACTS_PER_MENTION),
});

export const extractionResultSchema = z.object({
  document_id: z.string(),
  people: z.array(extractionPersonSchema).max(MAX_MENTIONS_PER_DOCUMENT),
});

export type RawExtractionResult = z.infer<typeof extractionResultSchema>;

// ---------------------------------------------------------------------------
// JSON Schema for Fireworks `response_format` (subset: no external $ref)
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
                    "place",
                    "relationship",
                    "other",
                  ],
                },
                raw_value: { type: "string" },
                source_page: { type: "integer" },
                source_quote: { type: "string" },
                source_locator_status: { enum: ["verified", "approximate", "unavailable"] },
                ambiguity_status: { enum: ["none", "ambiguous", "partial", "not_found"] },
                calendar_system: { enum: ["gregorian", "jalali", "unknown"] },
                identifier_type: { enum: ["passport", "national_id", "other"] },
                relationship_role: {
                  enum: ["father", "mother", "spouse", "child", "sibling", "other"],
                },
                relationship_person: { type: "string" },
              },
            },
          },
        },
      },
    },
  },
};

// ---------------------------------------------------------------------------
// Validated (post-processed) extraction types
// ---------------------------------------------------------------------------

export interface ValidatedFact {
  readonly attributeType: AttributeType;
  readonly rawValue: string;
  readonly sourcePage: number | null;
  readonly sourceQuote: string | null;
  readonly sourceLocatorStatus: SourceLocatorStatus;
  readonly ambiguityStatus: AmbiguityStatus;
  readonly calendarSystem: string | null;
  readonly identifierType: string | null;
  readonly relationshipRole: string | null;
  readonly relationshipPerson: string | null;
  /** True when the fact has a raw value, valid page, non-empty quote and a usable locator. */
  readonly evidenceGrade: boolean;
}

export interface ValidatedMention {
  readonly mentionKey: string;
  readonly roleInDocument: string | null;
  readonly displayName: string | null;
  readonly extractionStatus: MentionExtractionStatus;
  readonly facts: readonly ValidatedFact[];
}

export interface ValidatedExtraction {
  readonly documentId: string;
  readonly mentions: readonly ValidatedMention[];
  readonly modelId: string;
}

export interface PostValidateContext {
  readonly documentId: string;
  readonly pageCount: number;
  readonly modelId: string;
}

function normalizeOptionalText(value: string | null | undefined, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, maxLength);
}

function uniqueMentionKey(base: string, usedKeys: Set<string>, fallback: string): string {
  const trimmed = base.trim();
  const candidate = trimmed.length > 0 ? trimmed : fallback;
  if (!usedKeys.has(candidate)) {
    usedKeys.add(candidate);
    return candidate;
  }
  let suffix = 2;
  while (usedKeys.has(`${candidate}_${suffix}`)) suffix += 1;
  const unique = `${candidate}_${suffix}`;
  usedKeys.add(unique);
  return unique;
}

/**
 * Validates raw model output and applies provenance post-processing.
 * Throws `MODEL_SCHEMA_INVALID` or `MODEL_DOCUMENT_ID_MISMATCH` on contract violations.
 */
export function postValidateExtraction(
  raw: unknown,
  context: PostValidateContext,
): ValidatedExtraction {
  const parsed = extractionResultSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("MODEL_SCHEMA_INVALID", {
      details: {
        issues: parsed.error.issues.slice(0, 10).map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
  }

  const result = parsed.data;
  if (result.document_id !== context.documentId) {
    throw new AppError("MODEL_DOCUMENT_ID_MISMATCH", {
      details: { expected: context.documentId, received: result.document_id },
    });
  }

  const usedKeys = new Set<string>();
  const mentions: ValidatedMention[] = result.people.map((person, personIndex) => {
    const mentionKey = uniqueMentionKey(
      person.mention_key,
      usedKeys,
      `p${String(personIndex + 1)}`,
    );

    const facts: ValidatedFact[] = [];
    for (const fact of person.facts) {
      const rawValue = fact.raw_value.trim();
      if (rawValue.length === 0) continue;

      const pageInRange =
        Number.isInteger(fact.source_page) &&
        fact.source_page >= 1 &&
        fact.source_page <= context.pageCount;
      const sourcePage = pageInRange ? fact.source_page : null;

      const quote = normalizeOptionalText(fact.source_quote, 500);
      let sourceLocatorStatus: SourceLocatorStatus = fact.source_locator_status;
      if (sourcePage === null || quote === null) {
        sourceLocatorStatus = "unavailable";
      }

      const attributeType: AttributeType = fact.attribute_type;
      const identifierType =
        attributeType === "document_id" ? (fact.identifier_type ?? "other") : null;
      const relationshipRole =
        attributeType === "relationship" ? (fact.relationship_role ?? "other") : null;
      const relationshipPerson =
        attributeType === "relationship"
          ? normalizeOptionalText(fact.relationship_person, 200)
          : null;

      facts.push({
        attributeType,
        rawValue: rawValue.slice(0, 300),
        sourcePage,
        sourceQuote: quote,
        sourceLocatorStatus,
        ambiguityStatus: fact.ambiguity_status ?? "none",
        calendarSystem: fact.calendar_system ?? null,
        identifierType,
        relationshipRole,
        relationshipPerson,
        evidenceGrade: sourceLocatorStatus !== "unavailable",
      });
    }

    return {
      mentionKey,
      roleInDocument: normalizeOptionalText(person.role_in_document, 120),
      displayName: normalizeOptionalText(person.display_name, 200),
      extractionStatus: person.extraction_status,
      facts,
    };
  });

  return {
    documentId: context.documentId,
    mentions,
    modelId: context.modelId,
  };
}

export { EXTRACTION_SCHEMA_VERSION };
