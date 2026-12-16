/**
 * Deterministic person-name comparison (TDD §9.1 / Contracts §4.4).
 *
 * Rules, evaluated in order:
 *   1. exact normalized token-set equality (order-insensitive) → `agree`
 *   2. equal after the curated transliteration table → `possible_equivalent`
 *   3. initial + surname (e.g. "M RAHIMI" vs "Maryam Rahimi") → `possible_equivalent`
 *   4. fuzzy spelling variant (edit distance) → `possible_equivalent`
 *   5. otherwise → `conflict`
 *
 * A transliteration or fuzzy match is a comparison signal, never proof of identity.
 */

import type { ComparisonStatus } from "@/lib/supabase/database.types";

import { arraysEqual, normalizeNameTokens } from "./text";
import { transliterateTokens } from "./transliteration";

export interface NameComparison {
  readonly status: ComparisonStatus;
  readonly method: string;
  readonly detail: Record<string, unknown>;
}

/** Classic Levenshtein edit distance (insert, delete, substitute). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let previousRow = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const currentRow = new Array<number>(b.length + 1);
    currentRow[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const substitutionCost = a[i - 1] === b[j - 1] ? 0 : 1;
      const deletion = (previousRow[j] ?? 0) + 1;
      const insertion = (currentRow[j - 1] ?? 0) + 1;
      const substitution = (previousRow[j - 1] ?? 0) + substitutionCost;
      currentRow[j] = Math.min(deletion, insertion, substitution);
    }
    previousRow = currentRow;
  }
  return previousRow[b.length] ?? 0;
}

function sortedTokens(tokens: readonly string[]): string[] {
  return [...tokens].sort();
}

function isInitialMatch(short: string, full: string): boolean {
  return short.length === 1 && full.length > 1 && full.startsWith(short);
}

function tokensMatchFuzzy(a: string, b: string): boolean {
  if (a === b) return true;
  const distance = levenshtein(a, b);
  if (a.length >= 4 && b.length >= 4 && distance <= 1) return true;
  if (a.length >= 6 && b.length >= 6 && distance <= 2) return true;
  return false;
}

export function compareNames(a: string, b: string): NameComparison {
  const nameA = normalizeNameTokens(a);
  const nameB = normalizeNameTokens(b);
  const detailBase = {
    a: { raw: a, tokens: nameA.tokens },
    b: { raw: b, tokens: nameB.tokens },
  };

  if (nameA.tokens.length === 0 || nameB.tokens.length === 0) {
    return { status: "not_comparable", method: "name_empty", detail: detailBase };
  }

  const sortedA = sortedTokens(nameA.tokens);
  const sortedB = sortedTokens(nameB.tokens);

  // 1. Exact normalized token-set equality (order-insensitive).
  if (arraysEqual(sortedA, sortedB)) {
    return { status: "agree", method: "name_exact", detail: detailBase };
  }

  const translitA = transliterateTokens(nameA.tokens);
  const translitB = transliterateTokens(nameB.tokens);
  const sortedTranslitA = sortedTokens(translitA.tokens);
  const sortedTranslitB = sortedTokens(translitB.tokens);
  const translitDetail = {
    ...detailBase,
    transliteratedA: sortedTranslitA,
    transliteratedB: sortedTranslitB,
  };

  // 2. Equal after applying the curated transliteration table.
  if ((translitA.changed || translitB.changed) && arraysEqual(sortedTranslitA, sortedTranslitB)) {
    return { status: "possible_equivalent", method: "name_transliteration", detail: translitDetail };
  }

  if (sortedTranslitA.length === sortedTranslitB.length) {
    // 3. Initial + surname, aligned on sorted tokens.
    const initialMatch = sortedTranslitA.every((tokenA, index) => {
      const tokenB = sortedTranslitB[index] ?? "";
      return tokenA === tokenB || isInitialMatch(tokenA, tokenB) || isInitialMatch(tokenB, tokenA);
    });
    if (initialMatch) {
      return { status: "possible_equivalent", method: "name_initial_surname", detail: translitDetail };
    }

    // 4. Fuzzy spelling variants.
    const fuzzyMatch = sortedTranslitA.every((tokenA, index) =>
      tokensMatchFuzzy(tokenA, sortedTranslitB[index] ?? ""),
    );
    if (fuzzyMatch) {
      return { status: "possible_equivalent", method: "name_fuzzy_variant", detail: translitDetail };
    }
  }

  // 5. Both names exist but none of the equivalence rules match.
  return { status: "conflict", method: "name_no_match", detail: detailBase };
}
