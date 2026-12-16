import { describe, expect, it } from "vitest";

import { compareIdentifiers, normalizeIdentifier } from "@/lib/normalization/identifiers";

describe("identifiers", () => {
  it("normalizes case and whitespace", () => {
    expect(normalizeIdentifier(" p 1234567 ")).toBe("P1234567");
    expect(normalizeIdentifier("13-0441-0076")).toBe("13-0441-0076");
  });

  it("agrees on identical identifiers of the same type", () => {
    expect(
      compareIdentifiers(
        { raw: "P1234567", identifierType: "passport" },
        { raw: "p 1234567", identifierType: "passport" },
      ),
    ).toMatchObject({ status: "agree", method: "identifier_exact" });
  });

  it("reports a conflict when the same identifier type disagrees", () => {
    expect(
      compareIdentifiers(
        { raw: "P1234567", identifierType: "passport" },
        { raw: "P7654321", identifierType: "passport" },
      ),
    ).toMatchObject({ status: "conflict", method: "identifier_mismatch" });
  });

  it("never compares different identifier types", () => {
    expect(
      compareIdentifiers(
        { raw: "P1234567", identifierType: "passport" },
        { raw: "13-0441-0076", identifierType: "national_id" },
      ),
    ).toMatchObject({ status: "not_comparable", method: "identifier_type_mismatch" });
  });

  it("cannot compare identifiers with unknown types", () => {
    expect(
      compareIdentifiers(
        { raw: "P1234567", identifierType: null },
        { raw: "P1234567", identifierType: "passport" },
      ).status,
    ).toBe("not_comparable");
  });
});
