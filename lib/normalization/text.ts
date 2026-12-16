/**
 * Deterministic text normalization helpers (pure, no I/O).
 *
 * Normalization never replaces raw values: it only produces comparison forms.
 */

export type TextScript = "latin" | "arabic" | "mixed" | "other";

export interface NormalizedName {
  readonly raw: string;
  readonly normalized: string;
  readonly tokens: readonly string[];
  readonly script: TextScript;
}

const COMBINING_MARKS = /\p{M}/gu;
const ARABIC_HARAKAT = /[\u064B-\u065F\u0670]/g;
const NON_TOKEN_CHARACTERS = /[^\p{L}\p{N}]+/gu;
const LATIN_LETTER = /\p{Script=Latin}/u;
const ARABIC_LETTER = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/u;

/** Unicode NFKC normalization. */
export function normalizeUnicode(value: string): string {
  return value.normalize("NFKC");
}

/** Lowercases for comparison (locale-independent). */
export function foldCase(value: string): string {
  return value.toLowerCase();
}

/** Removes combining marks and Arabic harakat (comparison only). */
export function stripDiacritics(value: string): string {
  return value
    .normalize("NFD")
    .replace(ARABIC_HARAKAT, "")
    .replace(COMBINING_MARKS, "")
    .normalize("NFC");
}

/**
 * Unifies common Arabic/Persian letter variants so script-specific spelling
 * differences do not prevent a match (comparison only; raw values untouched).
 */
export function normalizeScript(value: string): string {
  return value
    .replace(/[\u064A\u0649]/g, "\u06CC") // ي / ى → ی
    .replace(/\u0643/g, "\u06A9") // ك → ک
    .replace(/[\u0629\u06C0]/g, "\u0647") // ة / ۀ → ه
    .replace(/\u0624/g, "\u0648") // ؤ → و
    .replace(/[\u0622\u0623\u0625]/g, "\u0627") // آ / أ / إ → ا
    .replace(/\u0621/g, ""); // bare hamza
}

export function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** Unicode-aware tokenization: letters and numbers only, lower-cased. */
export function tokenize(value: string): string[] {
  const cleaned = foldCase(normalizeScript(normalizeUnicode(value)));
  return cleaned
    .split(NON_TOKEN_CHARACTERS)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
}

export function detectScript(value: string): TextScript {
  let hasLatin = false;
  let hasArabic = false;
  for (const character of value) {
    if (LATIN_LETTER.test(character)) hasLatin = true;
    else if (ARABIC_LETTER.test(character)) hasArabic = true;
  }
  if (hasLatin && hasArabic) return "mixed";
  if (hasLatin) return "latin";
  if (hasArabic) return "arabic";
  return "other";
}

/** Order-insensitive equality for two token lists. */
export function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((value, index) => value === b[index]);
}

/** Comparison form for a person/place name: normalized tokens joined by spaces. */
export function normalizeNameTokens(raw: string): NormalizedName {
  const tokens = tokenize(raw).map((token) => stripDiacritics(token));
  return {
    raw,
    normalized: tokens.join(" "),
    tokens,
    script: detectScript(raw),
  };
}
