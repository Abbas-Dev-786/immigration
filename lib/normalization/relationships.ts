/**
 * Relationship comparison (Contracts §4.7).
 *
 * `relationship_role` is the related person's relationship TO the mention
 * subject (father, mother, spouse, child, sibling, other); `relationship_person`
 * is the related person's name as written.
 *
 * Same related person + same role → `agree`; same related person + different
 * role → `conflict` (e.g. "daughter of Ahmad" vs "sister of Ahmad"); different
 * related person → `not_comparable`.
 */

import type { ComparisonStatus } from "@/lib/supabase/database.types";

import { compareNames } from "./names";
import { normalizeNameTokens } from "./text";

export interface RelationshipFactInput {
  readonly role: string | null;
  readonly person: string | null;
}

export interface RelationshipComparison {
  readonly status: ComparisonStatus;
  readonly method: string;
  readonly detail: Record<string, unknown>;
}

const ROLE_SYNONYMS: Readonly<Record<string, string>> = {
  father: "father",
  dad: "father",
  mother: "mother",
  mom: "mother",
  spouse: "spouse",
  husband: "spouse",
  wife: "spouse",
  child: "child",
  son: "child",
  daughter: "child",
  sibling: "sibling",
  brother: "sibling",
  sister: "sibling",
  other: "other",
};

export function normalizeRelationshipRole(raw: string | null | undefined): string {
  if (typeof raw !== "string") return "other";
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return ROLE_SYNONYMS[key] ?? "other";
}

export function compareRelationships(
  a: RelationshipFactInput,
  b: RelationshipFactInput,
): RelationshipComparison {
  const roleA = normalizeRelationshipRole(a.role);
  const roleB = normalizeRelationshipRole(b.role);
  const personA = a.person ?? "";
  const personB = b.person ?? "";
  const detail = {
    a: { role: roleA, person: personA },
    b: { role: roleB, person: personB },
  };

  if (
    normalizeNameTokens(personA).tokens.length === 0 ||
    normalizeNameTokens(personB).tokens.length === 0
  ) {
    return { status: "not_comparable", method: "relationship_person_missing", detail };
  }

  const personComparison = compareNames(personA, personB);
  const samePerson =
    personComparison.status === "agree" || personComparison.status === "possible_equivalent";

  if (!samePerson) {
    return {
      status: "not_comparable",
      method: "relationship_different_person",
      detail: { ...detail, personComparison: personComparison.status },
    };
  }

  if (roleA === roleB) {
    return { status: "agree", method: "relationship_consistent", detail };
  }

  return {
    status: "conflict",
    method: "relationship_role_conflict",
    detail: { ...detail, reason: "different_roles_same_person" },
  };
}
