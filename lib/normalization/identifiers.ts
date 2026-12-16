/**
 * Document identifier comparison (Contracts §4.5).
 *
 * Identifiers are only comparable when both sides carry the same known
 * identifier type (passport vs passport, national_id vs national_id, …).
 * Different types (passport vs national ID) are `not_comparable`, never a conflict.
 */

import type { ComparisonStatus } from "@/lib/supabase/database.types";

export interface IdentifierInput {
  readonly raw: string;
  readonly identifierType: string | null;
}

export interface IdentifierComparison {
  readonly status: ComparisonStatus;
  readonly method: string;
  readonly detail: Record<string, unknown>;
}

const KNOWN_IDENTIFIER_TYPES: ReadonlySet<string> = new Set(["passport", "national_id", "other"]);

export function normalizeIdentifier(raw: string): string {
  return raw.normalize("NFKC").toUpperCase().replace(/\s+/g, "").trim();
}

export function compareIdentifiers(a: IdentifierInput, b: IdentifierInput): IdentifierComparison {
  const typeA = (a.identifierType ?? "").trim().toLowerCase();
  const typeB = (b.identifierType ?? "").trim().toLowerCase();
  const normalizedA = normalizeIdentifier(a.raw);
  const normalizedB = normalizeIdentifier(b.raw);
  const detail = {
    a: { raw: a.raw, normalized: normalizedA, type: typeA.length > 0 ? typeA : null },
    b: { raw: b.raw, normalized: normalizedB, type: typeB.length > 0 ? typeB : null },
  };

  if (!KNOWN_IDENTIFIER_TYPES.has(typeA) || !KNOWN_IDENTIFIER_TYPES.has(typeB)) {
    return { status: "not_comparable", method: "identifier_type_unknown", detail };
  }
  if (typeA !== typeB) {
    return { status: "not_comparable", method: "identifier_type_mismatch", detail };
  }
  if (normalizedA.length === 0 || normalizedB.length === 0) {
    return { status: "not_comparable", method: "identifier_empty", detail };
  }
  if (normalizedA === normalizedB) {
    return { status: "agree", method: "identifier_exact", detail };
  }
  return { status: "conflict", method: "identifier_mismatch", detail };
}
