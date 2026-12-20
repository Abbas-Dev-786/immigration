/**
 * Normalization barrel + `normalizeFact` (produces the stored comparison form
 * and method/version metadata for one extracted fact; raw values are untouched).
 */

import { NORMALIZATION_VERSION } from "@/lib/constants"
import type { AttributeType } from "@/lib/supabase/database.types"

import { parseDate } from "./dates"
import { normalizeIdentifier } from "./identifiers"
import { normalizeRelationshipRole } from "./relationships"
import { normalizeNameTokens } from "./text"
import { transliterateTokens } from "./transliteration"

export { parseDate, compareDates, JALAALI_CONVERSION_VERSION } from "./dates"
export type {
  ParsedDate,
  DateComparison,
  CalendarSystem,
  DatePrecision,
  ParsedDateStatus,
} from "./dates"
export { normalizeIdentifier, compareIdentifiers } from "./identifiers"
export { compareNames, levenshtein } from "./names"
export { normalizePlaceTokens, comparePlaces } from "./places"
export {
  normalizeRelationshipRole,
  compareRelationships,
} from "./relationships"
export {
  normalizeUnicode,
  foldCase,
  stripDiacritics,
  normalizeScript,
  normalizeWhitespace,
  tokenize,
  detectScript,
  normalizeNameTokens,
  arraysEqual,
} from "./text"
export {
  TRANSLITERATION_VERSION,
  toAsciiDigits,
  transliterateToken,
  transliterateTokens,
} from "./transliteration"

export interface FactForNormalization {
  readonly attributeType: AttributeType
  readonly rawValue: string
  readonly calendarSystem?: string | null
  readonly identifierType?: string | null
  readonly relationshipRole?: string | null
  readonly relationshipPerson?: string | null
}

export interface NormalizedFactValue {
  readonly normalizedValue: string | null
  readonly normalizationMethod: string
}

/** Deterministic, versioned comparison form for one fact. */
export function normalizeFact(fact: FactForNormalization): NormalizedFactValue {
  switch (fact.attributeType) {
    case "name":
    case "alias": {
      const name = normalizeNameTokens(fact.rawValue)
      return {
        normalizedValue: name.tokens.length > 0 ? name.normalized : null,
        normalizationMethod: `${NORMALIZATION_VERSION}:name`,
      }
    }
    case "dob":
    case "document_expiry":
    case "document_date": {
      const parsed = parseDate(fact.rawValue, fact.calendarSystem)
      if (parsed.status !== "parsed") {
        return {
          normalizedValue: null,
          normalizationMethod: `${NORMALIZATION_VERSION}:date:${parsed.status}`,
        }
      }
      let value: string | null = null
      if (parsed.isoDate !== undefined) {
        value = parsed.isoDate
      } else if (parsed.year !== undefined) {
        value =
          parsed.month !== undefined
            ? `${String(parsed.year)}-${String(parsed.month).padStart(2, "0")}`
            : String(parsed.year)
      }
      const method =
        parsed.calendarSystem === "jalali"
          ? `${NORMALIZATION_VERSION}:jalali:${parsed.conversionMethod ?? "converted"}`
          : `${NORMALIZATION_VERSION}:date`
      return { normalizedValue: value, normalizationMethod: method }
    }
    case "document_id": {
      const normalized = normalizeIdentifier(fact.rawValue)
      return {
        normalizedValue: normalized.length > 0 ? normalized : null,
        normalizationMethod: `${NORMALIZATION_VERSION}:identifier`,
      }
    }
    case "place": {
      const tokens = normalizeNameTokens(fact.rawValue).tokens
      const joined = transliterateTokens(tokens).tokens.join(" ")
      return {
        normalizedValue: joined.length > 0 ? joined : null,
        normalizationMethod: `${NORMALIZATION_VERSION}:place`,
      }
    }
    case "relationship": {
      const role = normalizeRelationshipRole(fact.relationshipRole)
      const person = normalizeNameTokens(
        fact.relationshipPerson ?? ""
      ).normalized
      return {
        normalizedValue: person.length > 0 ? `${role}:${person}` : role,
        normalizationMethod: `${NORMALIZATION_VERSION}:relationship`,
      }
    }
    case "other":
    default:
      return {
        normalizedValue: null,
        normalizationMethod: `${NORMALIZATION_VERSION}:none`,
      }
  }
}
