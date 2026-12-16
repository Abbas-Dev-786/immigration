import { describe, expect, it } from "vitest";

import {
  compareRelationships,
  normalizeRelationshipRole,
} from "@/lib/normalization/relationships";

describe("relationships", () => {
  it("normalizes role synonyms", () => {
    expect(normalizeRelationshipRole("Daughter")).toBe("child");
    expect(normalizeRelationshipRole("sister")).toBe("sibling");
    expect(normalizeRelationshipRole("dad")).toBe("father");
    expect(normalizeRelationshipRole(null)).toBe("other");
  });

  it("agrees when the same related person has the same role (across scripts)", () => {
    expect(
      compareRelationships(
        { role: "father", person: "احمد رحیمی" },
        { role: "father", person: "Ahmad Rahimi" },
      ),
    ).toMatchObject({ status: "agree", method: "relationship_consistent" });
  });

  it("flags a conflict when the same related person is given different roles", () => {
    expect(
      compareRelationships(
        { role: "father", person: "Ahmad Rahimi" },
        { role: "sibling", person: "Ahmad Rahimi" },
      ),
    ).toMatchObject({ status: "conflict", method: "relationship_role_conflict" });
  });

  it("does not compare relationships that refer to different people", () => {
    expect(
      compareRelationships(
        { role: "father", person: "Ahmad Rahimi" },
        { role: "mother", person: "Fatima Rahimi" },
      ),
    ).toMatchObject({ status: "not_comparable", method: "relationship_different_person" });
  });
});
