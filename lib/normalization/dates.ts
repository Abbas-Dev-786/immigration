/**
 * Deterministic date parsing and comparison (TDD §9.2).
 *
 * Supported inputs:
 *   - Gregorian: `YYYY-MM-DD`, `D MMM YYYY` / `D Month YYYY`, `DD/MM/YYYY`
 *     (ambiguous when both leading numbers ≤ 12), `YYYY`, `YYYY-MM`.
 *   - Jalali (Solar Hijri): `D <Persian month name> YYYY` with Persian or ASCII
 *     digits, converted with `jalaali-js` and verified by a round-trip check.
 *
 * Unsupported or ambiguous inputs are reported as such — missing components are
 * never inferred and calendar systems are never guessed from numbers alone.
 */

import { isValidJalaaliDate, toGregorian, toJalaali } from "jalaali-js";

import type { ComparisonStatus } from "@/lib/supabase/database.types";

import { normalizeScript, foldCase, normalizeUnicode, normalizeWhitespace } from "./text";
import { toAsciiDigits } from "./transliteration";

export const JALAALI_CONVERSION_VERSION = "jalaali-js@2.0.1";

export type CalendarSystem = "gregorian" | "jalali" | "unknown";
export type DatePrecision = "year" | "month" | "day" | "unknown";
export type ParsedDateStatus = "parsed" | "ambiguous" | "unsupported" | "invalid";

export interface ParsedDate {
  readonly raw: string;
  readonly calendarSystem: CalendarSystem;
  readonly year?: number;
  readonly month?: number;
  readonly day?: number;
  /** ISO `YYYY-MM-DD`, only when deterministic conversion succeeds (day precision). */
  readonly isoDate?: string;
  readonly precision: DatePrecision;
  readonly conversionMethod?: string;
  readonly conversionVersion?: string;
  readonly status: ParsedDateStatus;
  readonly reason?: string;
}

export interface DateComparison {
  readonly status: ComparisonStatus;
  readonly method: string;
  readonly detail: Record<string, unknown>;
}

const GREGORIAN_MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const JALALI_MONTHS: Readonly<Record<string, number>> = {
  // Persian names after normalizeScript/foldCase (آ → ا)
  "فروردین": 1,
  "اردیبهشت": 2,
  "خرداد": 3,
  "تیر": 4,
  "مرداد": 5,
  "شهریور": 6,
  "مهر": 7,
  "ابان": 8,
  "اذر": 9,
  "دی": 10,
  "بهمن": 11,
  "اسفند": 12,
  // Latin transliterations
  farvardin: 1,
  ordibehesht: 2,
  khordad: 3,
  tir: 4,
  mordad: 5,
  shahrivar: 6,
  mehr: 7,
  aban: 8,
  azar: 9,
  dey: 10,
  bahman: 11,
  esfand: 12,
};

function isValidGregorianDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parsedGregorianDay(raw: string, year: number, month: number, day: number): ParsedDate {
  if (!isValidGregorianDate(year, month, day)) {
    return {
      raw,
      calendarSystem: "gregorian",
      year,
      month,
      day,
      precision: "day",
      status: "invalid",
      reason: "invalid_gregorian_date",
    };
  }
  return {
    raw,
    calendarSystem: "gregorian",
    year,
    month,
    day,
    isoDate: formatIsoDate(year, month, day),
    precision: "day",
    conversionMethod: "gregorian-format",
    status: "parsed",
  };
}

function parsedJalaliDay(raw: string, year: number, month: number, day: number): ParsedDate {
  const base = { raw, calendarSystem: "jalali" as const, year, month, day, precision: "day" as const };
  if (!isValidJalaaliDate(year, month, day)) {
    return { ...base, status: "invalid", reason: "invalid_jalali_date" };
  }
  const gregorian = toGregorian(year, month, day);
  const roundTrip = toJalaali(gregorian.gy, gregorian.gm, gregorian.gd);
  if (roundTrip.jy !== year || roundTrip.jm !== month || roundTrip.jd !== day) {
    return { ...base, status: "invalid", reason: "conversion_round_trip_failed" };
  }
  return {
    ...base,
    isoDate: formatIsoDate(gregorian.gy, gregorian.gm, gregorian.gd),
    conversionMethod: "jalaali-to-gregorian",
    conversionVersion: JALAALI_CONVERSION_VERSION,
    status: "parsed",
  };
}

/**
 * Parses a date string into a structured `ParsedDate`.
 * `hint` is the optional calendar hint attached to the extracted fact.
 */
export function parseDate(raw: string, hint?: string | null): ParsedDate {
  const unsupported: ParsedDate = {
    raw,
    calendarSystem: "unknown",
    precision: "unknown",
    status: "unsupported",
  };

  const ascii = normalizeWhitespace(toAsciiDigits(normalizeUnicode(raw)));
  if (ascii.length === 0) return { ...unsupported, status: "invalid", reason: "empty" };

  const normalizedHint = typeof hint === "string" ? hint.trim().toLowerCase() : null;

  // YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(ascii);
  if (isoMatch !== null) {
    return parsedGregorianDay(raw, Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // YYYY-MM (month precision)
  const yearMonthMatch = /^(\d{4})-(\d{1,2})$/.exec(ascii);
  if (yearMonthMatch !== null) {
    const year = Number(yearMonthMatch[1]);
    const month = Number(yearMonthMatch[2]);
    if (month < 1 || month > 12) {
      return { raw, calendarSystem: "gregorian", year, month, precision: "month", status: "invalid", reason: "invalid_month" };
    }
    return { raw, calendarSystem: "gregorian", year, month, precision: "month", conversionMethod: "gregorian-format", status: "parsed" };
  }

  // DD/MM/YYYY — numeric jalali hints are not guessed; day/month order must be unambiguous
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(ascii);
  if (slashMatch !== null) {
    if (normalizedHint === "jalali") {
      return {
        raw,
        calendarSystem: "jalali",
        precision: "day",
        status: "unsupported",
        reason: "numeric_jalali_not_supported",
      };
    }
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    if (first >= 1 && first <= 12 && second >= 1 && second <= 12) {
      return {
        raw,
        calendarSystem: "gregorian",
        year,
        precision: "day",
        status: "ambiguous",
        reason: "day_month_order_ambiguous",
      };
    }
    const day = first > 12 ? first : second;
    const month = first > 12 ? second : first;
    return parsedGregorianDay(raw, year, month, day);
  }

  // D <MonthName> YYYY — Gregorian or Jalali month names
  const namedMonthMatch = /^(\d{1,2})\s+([\p{L}]+)\.?\s+(\d{4})$/u.exec(ascii);
  if (namedMonthMatch !== null) {
    const day = Number(namedMonthMatch[1]);
    const monthToken = normalizeScript(foldCase(namedMonthMatch[2]));
    const year = Number(namedMonthMatch[3]);

    const jalaliMonth = JALALI_MONTHS[monthToken];
    if (jalaliMonth !== undefined) {
      return parsedJalaliDay(raw, year, jalaliMonth, day);
    }

    const gregorianMonthNumber = GREGORIAN_MONTHS[monthToken];
    if (gregorianMonthNumber !== undefined) {
      return parsedGregorianDay(raw, year, gregorianMonthNumber, day);
    }

    return { ...unsupported, status: "unsupported", reason: "unknown_month_name" };
  }

  // YYYY (year precision)
  const yearOnlyMatch = /^(\d{4})$/.exec(ascii);
  if (yearOnlyMatch !== null) {
    const year = Number(yearOnlyMatch[1]);
    if (year < 1000 || year > 2999) {
      return { raw, calendarSystem: "gregorian", year, precision: "year", status: "invalid", reason: "year_out_of_range" };
    }
    return { raw, calendarSystem: "gregorian", year, precision: "year", conversionMethod: "gregorian-format", status: "parsed" };
  }

  return { ...unsupported, status: "unsupported", reason: "unrecognized_format" };
}

function summarizeParsedDate(date: ParsedDate): Record<string, unknown> {
  return {
    raw: date.raw,
    calendarSystem: date.calendarSystem,
    precision: date.precision,
    status: date.status,
    year: date.year ?? null,
    month: date.month ?? null,
    day: date.day ?? null,
    isoDate: date.isoDate ?? null,
    conversionMethod: date.conversionMethod ?? null,
  };
}

/**
 * Compares two parsed dates:
 *   - unparsed/ambiguous/unsupported → `not_comparable`
 *   - both day precision → `agree` (exact or calendar-converted) or `conflict`
 *   - mixed precision → compare only known components; compatible →
 *     `possible_equivalent`, incompatible → `conflict`
 *   - same partial precision → `agree` or `conflict`
 */
function gregorianParts(date: ParsedDate): { readonly year?: number; readonly month?: number; readonly day?: number } {
  if (date.calendarSystem === "jalali" && date.isoDate !== undefined) {
    const [yearPart, monthPart, dayPart] = date.isoDate.split("-").map((part) => Number(part));
    if (
      yearPart !== undefined &&
      monthPart !== undefined &&
      dayPart !== undefined &&
      Number.isFinite(yearPart) &&
      Number.isFinite(monthPart) &&
      Number.isFinite(dayPart)
    ) {
      return { year: yearPart, month: monthPart, day: dayPart };
    }
  }
  return { year: date.year, month: date.month, day: date.day };
}

export function compareDates(a: ParsedDate, b: ParsedDate): DateComparison {
  const detail = { a: summarizeParsedDate(a), b: summarizeParsedDate(b) };

  if (a.status !== "parsed" || b.status !== "parsed") {
    return {
      status: "not_comparable",
      method: "date_unparsed",
      detail: { ...detail, reason: `${a.status}/${b.status}` },
    };
  }

  if (a.precision === "day" && b.precision === "day") {
    if (a.isoDate !== undefined && a.isoDate === b.isoDate) {
      const converted = a.calendarSystem === "jalali" || b.calendarSystem === "jalali";
      return { status: "agree", method: converted ? "date_calendar_converted" : "date_exact", detail };
    }
    return { status: "conflict", method: "date_mismatch", detail };
  }

  // Partial precision: compare only known components, in a common (Gregorian) calendar.
  const partsA = gregorianParts(a);
  const partsB = gregorianParts(b);

  if (partsA.year !== undefined && partsB.year !== undefined && partsA.year !== partsB.year) {
    return { status: "conflict", method: "date_partial_conflict", detail: { ...detail, reason: "year_mismatch" } };
  }
  if (partsA.month !== undefined && partsB.month !== undefined && partsA.month !== partsB.month) {
    return { status: "conflict", method: "date_partial_conflict", detail: { ...detail, reason: "month_mismatch" } };
  }
  if (partsA.day !== undefined && partsB.day !== undefined && partsA.day !== partsB.day) {
    return { status: "conflict", method: "date_partial_conflict", detail: { ...detail, reason: "day_mismatch" } };
  }

  if (a.precision === b.precision) {
    return { status: "agree", method: "date_exact", detail };
  }
  return { status: "possible_equivalent", method: "date_partial_compatible", detail };
}
