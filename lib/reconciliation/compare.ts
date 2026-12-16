/**
 * Deterministic mention-to-mention comparison (Contracts §4–§5).
 *
 * Every attribute group yields one state (`agree`, `possible_equivalent`,
 * `conflict`, `missing`, `not_comparable`) with the representative fact IDs,
 * the comparison method and the full list of evaluated fact pairs.
 *
 * Group aggregation precedence: conflict > agree > possible_equivalent >
 * not_comparable > missing.
 *
 * Names: when both mentions have a primary `name` fact, the group state is
 * decided by primary-name comparisons. Alias comparisons are still recorded in
 * `details.pairs` for reviewer context but do not upgrade or downgrade the
 * primary state (they are decisive only when a mention has no primary name).
 */

import { compareDates, parseDate } from "@/lib/normalization/dates";
import { compareIdentifiers } from "@/lib/normalization/identifiers";
import { compareNames } from "@/lib/normalization/names";
import { comparePlaces } from "@/lib/normalization/places";
import { compareRelationships } from "@/lib/normalization/relationships";
import type {
  AttributeType,
  ComparisonStatus,
  SourceLocatorStatus,
} from "@/lib/supabase/database.types";

import { ATTRIBUTE_GROUPS, type AttributeGroup } from "./config";

export interface ComparisonFact {
  readonly id: string;
  readonly attributeType: AttributeType;
  readonly rawValue: string;
  readonly calendarSystem?: string | null;
  readonly identifierType?: string | null;
  readonly relationshipRole?: string | null;
  readonly relationshipPerson?: string | null;
  readonly sourcePage?: number | null;
  readonly sourceQuote?: string | null;
  readonly sourceLocatorStatus?: SourceLocatorStatus | null;
}

export interface ComparisonMention {
  readonly id: string;
  readonly documentId: string;
  readonly mentionKey: string;
  readonly facts: readonly ComparisonFact[];
}

export interface PairComparisonDetail {
  readonly factAId: string;
  readonly factBId: string;
  readonly status: ComparisonStatus;
  readonly method: string;
  readonly detail: Record<string, unknown>;
}

export interface GroupResult {
  readonly group: AttributeGroup;
  readonly state: ComparisonStatus;
  readonly method: string;
  readonly reason: string;
  readonly factAId: string | null;
  readonly factBId: string | null;
  /** All evaluated fact pairs for this group (including non-decisive alias pairs). */
  readonly pairs: readonly PairComparisonDetail[];
}

export type GroupResults = Readonly<Record<AttributeGroup, GroupResult>>;

export interface MentionComparison {
  readonly mentionAId: string;
  readonly mentionBId: string;
  readonly groups: GroupResults;
  readonly conflictCount: number;
  readonly availableGroups: number;
}

const STATE_PRECEDENCE: Readonly<Record<ComparisonStatus, number>> = {
  missing: 0,
  not_comparable: 1,
  possible_equivalent: 2,
  agree: 3,
  conflict: 4,
};

/** TDD §8.4: only facts with raw value + valid page + quote + usable locator are evidence-grade. */
export function isEvidenceGradeFact(fact: ComparisonFact): boolean {
  if (fact.rawValue.trim().length === 0) return false;
  if (fact.sourcePage === null || fact.sourcePage === undefined || fact.sourcePage < 1) return false;
  if (fact.sourceQuote === null || fact.sourceQuote === undefined || fact.sourceQuote.trim().length === 0) {
    return false;
  }
  if (
    fact.sourceLocatorStatus === null ||
    fact.sourceLocatorStatus === undefined ||
    fact.sourceLocatorStatus === "unavailable"
  ) {
    return false;
  }
  return true;
}

function factsForGroup(mention: ComparisonMention, group: AttributeGroup): ComparisonFact[] {
  return mention.facts.filter((fact) => {
    if (!isEvidenceGradeFact(fact)) return false;
    if (group === "name") return fact.attributeType === "name" || fact.attributeType === "alias";
    return fact.attributeType === group;
  });
}

function evaluatePair(
  group: AttributeGroup,
  factA: ComparisonFact,
  factB: ComparisonFact,
): PairComparisonDetail {
  switch (group) {
    case "name": {
      const result = compareNames(factA.rawValue, factB.rawValue);
      return { factAId: factA.id, factBId: factB.id, status: result.status, method: result.method, detail: result.detail };
    }
    case "dob": {
      const result = compareDates(
        parseDate(factA.rawValue, factA.calendarSystem),
        parseDate(factB.rawValue, factB.calendarSystem),
      );
      return { factAId: factA.id, factBId: factB.id, status: result.status, method: result.method, detail: result.detail };
    }
    case "document_id": {
      const result = compareIdentifiers(
        { raw: factA.rawValue, identifierType: factA.identifierType ?? null },
        { raw: factB.rawValue, identifierType: factB.identifierType ?? null },
      );
      return { factAId: factA.id, factBId: factB.id, status: result.status, method: result.method, detail: result.detail };
    }
    case "place": {
      const result = comparePlaces(factA.rawValue, factB.rawValue);
      return { factAId: factA.id, factBId: factB.id, status: result.status, method: result.method, detail: result.detail };
    }
    case "relationship": {
      const result = compareRelationships(
        { role: factA.relationshipRole ?? null, person: factA.relationshipPerson ?? null },
        { role: factB.relationshipRole ?? null, person: factB.relationshipPerson ?? null },
      );
      return { factAId: factA.id, factBId: factB.id, status: result.status, method: result.method, detail: result.detail };
    }
  }
}

function buildReason(group: AttributeGroup, state: ComparisonStatus, representative: PairComparisonDetail | null): string {
  if (representative === null) {
    return `One or both mentions have no ${group} facts.`;
  }
  switch (state) {
    case "agree":
      return `The ${group} facts agree (${representative.method}).`;
    case "possible_equivalent":
      return `The ${group} facts may be equivalent (${representative.method}); human review required.`;
    case "conflict":
      return `The ${group} facts conflict (${representative.method}).`;
    case "not_comparable":
      return `The ${group} facts cannot be compared safely (${representative.method}).`;
    case "missing":
      return `One or both mentions have no ${group} facts.`;
  }
}

function evaluateGroup(
  group: AttributeGroup,
  factsA: readonly ComparisonFact[],
  factsB: readonly ComparisonFact[],
): GroupResult {
  if (factsA.length === 0 || factsB.length === 0) {
    return {
      group,
      state: "missing",
      method: "no_facts",
      reason: buildReason(group, "missing", null),
      factAId: null,
      factBId: null,
      pairs: [],
    };
  }

  const allPairs: PairComparisonDetail[] = [];
  for (const factA of factsA) {
    for (const factB of factsB) {
      allPairs.push(evaluatePair(group, factA, factB));
    }
  }

  let decisivePairs = allPairs;
  if (group === "name") {
    const primaryA = factsA.filter((fact) => fact.attributeType === "name");
    const primaryB = factsB.filter((fact) => fact.attributeType === "name");
    if (primaryA.length > 0 && primaryB.length > 0) {
      decisivePairs = [];
      for (const factA of primaryA) {
        for (const factB of primaryB) {
          decisivePairs.push(evaluatePair(group, factA, factB));
        }
      }
    }
  }

  let state: ComparisonStatus = "missing";
  let representative: PairComparisonDetail | null = null;
  for (const pair of decisivePairs) {
    if (representative === null || STATE_PRECEDENCE[pair.status] > STATE_PRECEDENCE[state]) {
      state = pair.status;
      representative = pair;
    }
  }

  return {
    group,
    state,
    method: representative?.method ?? "no_facts",
    reason: buildReason(group, state, representative),
    factAId: representative?.factAId ?? null,
    factBId: representative?.factBId ?? null,
    pairs: allPairs,
  };
}

export function compareMentions(
  mentionA: ComparisonMention,
  mentionB: ComparisonMention,
): MentionComparison {
  const groupEntries = ATTRIBUTE_GROUPS.map((group) => {
    const result = evaluateGroup(
      group,
      factsForGroup(mentionA, group),
      factsForGroup(mentionB, group),
    );
    return [group, result] as const;
  });
  const groups = Object.fromEntries(groupEntries) as Record<AttributeGroup, GroupResult>;

  let conflictCount = 0;
  let availableGroups = 0;
  for (const group of ATTRIBUTE_GROUPS) {
    const state = groups[group].state;
    if (state === "conflict") conflictCount += 1;
    if (state === "agree" || state === "possible_equivalent" || state === "conflict") {
      availableGroups += 1;
    }
  }

  return {
    mentionAId: mentionA.id,
    mentionBId: mentionB.id,
    groups,
    conflictCount,
    availableGroups,
  };
}
