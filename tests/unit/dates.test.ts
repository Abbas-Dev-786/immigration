import { describe, expect, it } from "vitest";
import { toGregorian, toJalaali } from "jalaali-js";

import { compareDates, parseDate } from "@/lib/normalization/dates";

describe("parseDate — Gregorian", () => {
  it("parses common Gregorian day-precision formats", () => {
    expect(parseDate("21 MAR 1990")).toMatchObject({ status: "parsed", precision: "day", isoDate: "1990-03-21", calendarSystem: "gregorian" });
    expect(parseDate("21 March 1990")).toMatchObject({ status: "parsed", isoDate: "1990-03-21" });
    expect(parseDate("21/03/1990")).toMatchObject({ status: "parsed", isoDate: "1990-03-21" });
    expect(parseDate("1990-03-21")).toMatchObject({ status: "parsed", isoDate: "1990-03-21" });
  });

  it("keeps partial dates partial and never infers missing components", () => {
    const yearOnly = parseDate("1990");
    expect(yearOnly).toMatchObject({ status: "parsed", precision: "year", year: 1990 });
    expect(yearOnly.isoDate).toBeUndefined();
    expect(yearOnly.month).toBeUndefined();
    expect(yearOnly.day).toBeUndefined();
  });

  it("marks ambiguous day/month order as ambiguous instead of guessing", () => {
    const ambiguous = parseDate("04/05/1990");
    expect(ambiguous.status).toBe("ambiguous");
    expect(ambiguous.isoDate).toBeUndefined();
  });

  it("marks impossible dates invalid and unknown text unsupported", () => {
    expect(parseDate("31/02/1990").status).toBe("invalid");
    expect(parseDate("13/13/1990").status).toBe("invalid");
    expect(parseDate("sometime in spring").status).toBe("unsupported");
    expect(parseDate("").status).toBe("invalid");
  });
});

describe("parseDate — Jalali", () => {
  it("converts ۱ فروردین ۱۳۶۹ to 1990-03-21", () => {
    const parsed = parseDate("۱ فروردین ۱۳۶۹", "jalali");
    expect(parsed).toMatchObject({
      status: "parsed",
      calendarSystem: "jalali",
      precision: "day",
      isoDate: "1990-03-21",
      conversionMethod: "jalaali-to-gregorian",
    });
  });

  it("supports Latin transliterated month names and ASCII digits", () => {
    expect(parseDate("1 Farvardin 1369").isoDate).toBe("1990-03-21");
    expect(parseDate("2 Farvardin 1369").isoDate).toBe("1990-03-22");
    expect(parseDate("1 Farvardin 1370").isoDate).toBe("1991-03-21");
  });

  it("round-trips Jalaali dates through the pinned library", () => {
    for (let year = 1365; year <= 1395; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        for (const day of [1, 15, 29]) {
          const gregorian = toGregorian(year, month, day);
          const back = toJalaali(gregorian.gy, gregorian.gm, gregorian.gd);
          expect(back).toEqual({ jy: year, jm: month, jd: day });
        }
      }
    }
  });

  it("rejects invalid Jalali dates and numeric Jalali guesses", () => {
    expect(parseDate("1 Farvardin 1369", "jalali").status).toBe("parsed");
    expect(parseDate("1 Esfand 1369", "jalali").status).toBe("parsed");
    expect(parseDate("1 Farvardin 9999", "jalali").status).toBe("invalid");
    const numericJalali = parseDate("01/01/1369", "jalali");
    expect(numericJalali.status).toBe("unsupported");
    expect(numericJalali.reason).toBe("numeric_jalali_not_supported");
  });
});

describe("compareDates", () => {
  const gregorian = parseDate("21 MAR 1990");
  const jalali = parseDate("۱ فروردین ۱۳۶۹", "jalali");
  const yearOnly = parseDate("1990");
  const otherYear = parseDate("1991");
  const fullOtherYear = parseDate("21 MAR 1991");

  it("agrees across calendars after deterministic conversion", () => {
    expect(compareDates(gregorian, jalali)).toMatchObject({
      status: "agree",
      method: "date_calendar_converted",
    });
  });

  it("agrees on identical full dates", () => {
    expect(compareDates(gregorian, parseDate("21 March 1990")).method).toBe("date_exact");
  });

  it("treats partial dates as compatible only when known components agree", () => {
    expect(compareDates(yearOnly, gregorian)).toMatchObject({
      status: "possible_equivalent",
      method: "date_partial_compatible",
    });
    expect(compareDates(yearOnly, fullOtherYear)).toMatchObject({
      status: "conflict",
      method: "date_partial_conflict",
    });
    expect(compareDates(yearOnly, otherYear)).toMatchObject({
      status: "conflict",
      method: "date_partial_conflict",
    });
    expect(compareDates(yearOnly, parseDate("1990"))).toMatchObject({
      status: "agree",
      method: "date_exact",
    });
  });

  it("reports full-date mismatches as conflicts", () => {
    expect(compareDates(gregorian, fullOtherYear).status).toBe("conflict");
  });

  it("does not compare ambiguous or unsupported dates", () => {
    expect(compareDates(gregorian, parseDate("04/05/1990")).status).toBe("not_comparable");
    expect(compareDates(gregorian, parseDate("unknown")).status).toBe("not_comparable");
  });
});
