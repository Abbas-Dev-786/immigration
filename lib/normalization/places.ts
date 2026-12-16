/**
 * Place-name comparison (Contracts §4.6): tokenize + transliterate + drop
 * country tokens, then compare token sets.
 */

import type { ComparisonStatus } from "@/lib/supabase/database.types";

import { arraysEqual, normalizeNameTokens } from "./text";
import { transliterateTokens } from "./transliteration";

export interface PlaceComparison {
  readonly status: ComparisonStatus;
  readonly method: string;
  readonly detail: Record<string, unknown>;
}

const COUNTRY_TOKENS: ReadonlySet<string> = new Set(["afghanistan"]);

export function normalizePlaceTokens(raw: string): { readonly tokens: string[]; readonly transliterated: boolean } {
  const baseTokens = normalizeNameTokens(raw).tokens;
  const transliterated = transliterateTokens(baseTokens);
  const tokens = transliterated.tokens
    .filter((token) => !COUNTRY_TOKENS.has(token))
    .sort();
  return { tokens, transliterated: transliterated.changed };
}

export function comparePlaces(a: string, b: string): PlaceComparison {
  const placeA = normalizePlaceTokens(a);
  const placeB = normalizePlaceTokens(b);
  const detail = {
    a: { raw: a, tokens: placeA.tokens },
    b: { raw: b, tokens: placeB.tokens },
  };

  if (placeA.tokens.length === 0 || placeB.tokens.length === 0) {
    return { status: "not_comparable", method: "place_empty", detail };
  }
  if (arraysEqual(placeA.tokens, placeB.tokens)) {
    return {
      status: "agree",
      method: placeA.transliterated || placeB.transliterated ? "place_transliteration" : "place_exact",
      detail,
    };
  }

  // One place value contained in the other is compatible, not contradictory
  // (e.g. a residential address "Kart-e-Char, District 3, Kabul" contains "Kabul").
  const [shorter, longer] =
    placeA.tokens.length <= placeB.tokens.length
      ? [placeA.tokens, placeB.tokens]
      : [placeB.tokens, placeA.tokens];
  if (shorter.length > 0 && shorter.every((token) => longer.includes(token))) {
    return {
      status: "possible_equivalent",
      method: "place_component_subset",
      detail: { ...detail, reason: "one place value is contained in the other" },
    };
  }

  return { status: "conflict", method: "place_no_match", detail };
}
