/**
 * Curated Persian/Dari → Latin token transliteration table (versioned).
 *
 * Deliberately narrow (MVP scope): only the vocabulary used by the synthetic
 * demo case and its months. A transliteration match is a comparison signal
 * (`possible_equivalent`), never proof of identity, and never overwrites raw values.
 *
 * Keys are stored in the form produced by `tokenize` (normalizeScript folds
 * آ → ا, so month names such as آبان appear as ابان).
 */

import { TRANSLITERATION_VERSION } from "@/lib/constants";

export { TRANSLITERATION_VERSION };

const PERSIAN_TO_LATIN: Readonly<Record<string, string>> = {
  // Names / places
  "مریم": "maryam",
  "رحیمی": "rahimi",
  "احمد": "ahmad",
  "فاطمه": "fatima",
  "کابل": "kabul",
  "هرات": "herat",
  "افغانستان": "afghanistan",
  // Jalali month names (post-normalization forms)
  "فروردین": "farvardin",
  "اردیبهشت": "ordibehesht",
  "خرداد": "khordad",
  "تیر": "tir",
  "مرداد": "mordad",
  "شهریور": "shahrivar",
  "مهر": "mehr",
  "ابان": "aban",
  "اذر": "azar",
  "دی": "dey",
  "بهمن": "bahman",
  "اسفند": "esfand",
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Converts Persian/Arabic-Indic digits to ASCII digits. */
export function toAsciiDigits(value: string): string {
  let result = "";
  for (const character of value) {
    const persianIndex = PERSIAN_DIGITS.indexOf(character);
    if (persianIndex >= 0) {
      result += String(persianIndex);
      continue;
    }
    const arabicIndex = ARABIC_INDIC_DIGITS.indexOf(character);
    if (arabicIndex >= 0) {
      result += String(arabicIndex);
      continue;
    }
    result += character;
  }
  return result;
}

/** Returns the Latin transliteration of one normalized token, or null if unknown. */
export function transliterateToken(token: string): string | null {
  return PERSIAN_TO_LATIN[token] ?? null;
}

export interface TransliterationResult {
  readonly tokens: readonly string[];
  readonly changed: boolean;
}

/** Transliterates each token where the table has an entry; reports if anything changed. */
export function transliterateTokens(tokens: readonly string[]): TransliterationResult {
  let changed = false;
  const transliterated = tokens.map((token) => {
    const latin = PERSIAN_TO_LATIN[token];
    if (latin !== undefined) {
      changed = true;
      return latin;
    }
    return token;
  });
  return { tokens: transliterated, changed };
}
