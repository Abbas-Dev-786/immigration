/**
 * Safe reader for the stored `ranking_breakdown` jsonb (used by the UI and
 * the explanation payload builder). Never throws on malformed data.
 */

import type { Json } from "@/lib/supabase/database.types";

import { ATTRIBUTE_GROUPS, type AttributeGroup } from "./config";

export interface BreakdownGroupView {
  readonly group: AttributeGroup;
  readonly state: string;
  readonly weight: number;
  readonly earned: number;
  readonly method: string;
  readonly factAId: string | null;
  readonly factBId: string | null;
}

export interface BreakdownView {
  readonly configVersion: string | null;
  readonly score: number | null;
  readonly coverage: number | null;
  readonly availableWeight: number | null;
  readonly availableGroups: number | null;
  readonly conflictCount: number | null;
  readonly groups: readonly BreakdownGroupView[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export function readRankingBreakdown(value: Json): BreakdownView {
  const root = isRecord(value) ? value : {};
  const groupsRaw = isRecord(root.groups) ? root.groups : {};
  const groups: BreakdownGroupView[] = [];

  for (const group of ATTRIBUTE_GROUPS) {
    const record = isRecord(groupsRaw[group]) ? (groupsRaw[group] as Record<string, unknown>) : {};
    groups.push({
      group,
      state: stringOrNull(record.state) ?? "missing",
      weight: numberOrNull(record.weight) ?? 0,
      earned: numberOrNull(record.earned) ?? 0,
      method: stringOrNull(record.method) ?? "no_facts",
      factAId: stringOrNull(record.factAId),
      factBId: stringOrNull(record.factBId),
    });
  }

  return {
    configVersion: stringOrNull(root.configVersion),
    score: numberOrNull(root.score),
    coverage: numberOrNull(root.coverage),
    availableWeight: numberOrNull(root.availableWeight),
    availableGroups: numberOrNull(root.availableGroups),
    conflictCount: numberOrNull(root.conflictCount),
    groups,
  };
}
