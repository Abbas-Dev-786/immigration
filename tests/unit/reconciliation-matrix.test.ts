import { describe, expect, it } from "vitest";

import answerKeyRaw from "../../fixtures/answer-key.json";
import snapshotRaw from "../fixtures/extraction-snapshot.json";
import { ATTRIBUTE_GROUPS, type AttributeGroup } from "@/lib/reconciliation/config";
import { buildCandidateDrafts } from "@/lib/reconciliation/candidates";
import type { ComparisonMention } from "@/lib/reconciliation/compare";
import type { ComparisonStatus } from "@/lib/supabase/database.types";

interface SnapshotFile {
  readonly mentions: readonly ComparisonMention[];
}

interface AnswerKey {
  readonly expected_attribute_states: Readonly<Record<string, Readonly<Record<AttributeGroup, ComparisonStatus>>>>;
  readonly expected_review_labels_v1: Readonly<Record<string, string>>;
  readonly expected_links: {
    readonly same_person: readonly (readonly [string, string])[];
    readonly unresolved: readonly (readonly [string, string])[];
    readonly different_person: readonly (readonly [string, string])[];
  };
}

const snapshot = snapshotRaw as unknown as SnapshotFile;
const answerKey = answerKeyRaw as unknown as AnswerKey;

const drafts = buildCandidateDrafts(snapshot.mentions);
const draftByPair = new Map<string, (typeof drafts)[number]>(
  drafts.map((draft) => [`${draft.mentionAId}|${draft.mentionBId}`, draft] as const),
);

describe("reconciliation matrix (snapshot vs answer key)", () => {
  it("generates exactly the 28 cross-document pairs in canonical order", () => {
    expect(drafts).toHaveLength(28);
    for (const draft of drafts) {
      expect(draft.mentionAId < draft.mentionBId).toBe(true);
    }
    expect(new Set(drafts.map((draft) => `${draft.mentionAId}|${draft.mentionBId}`)).size).toBe(28);
  });

  it("reproduces all 28 expected attribute-state vectors (140 group states)", () => {
    let checkedGroups = 0;

    for (const [pairKey, expectedStates] of Object.entries(answerKey.expected_attribute_states)) {
      const draft = draftByPair.get(pairKey);
      expect(draft, `missing candidate for ${pairKey}`).toBeDefined();
      if (draft === undefined) continue;

      for (const group of ATTRIBUTE_GROUPS) {
        const actual = draft.rankingBreakdown.groups[group].state;
        expect(actual, `${pairKey} ${group}`).toBe(expectedStates[group]);
        checkedGroups += 1;
      }
    }

    expect(checkedGroups).toBe(28 * 5);
  });

  it("reproduces all 28 expected review labels for ranking config v1", () => {
    let checkedLabels = 0;

    for (const [pairKey, expectedLabel] of Object.entries(answerKey.expected_review_labels_v1)) {
      if (pairKey === "note") continue;
      const draft = draftByPair.get(pairKey);
      expect(draft?.reviewLabel, `${pairKey} label`).toBe(expectedLabel);
      checkedLabels += 1;
    }

    expect(checkedLabels).toBe(28);
  });

  it("surfaces the lookalike record (D7) as conflicting evidence on every pair", () => {
    for (const [a, b] of answerKey.expected_links.different_person) {
      const pairKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      const draft = draftByPair.get(pairKey);
      expect(draft?.reviewLabel, pairKey).toBe("conflicting_evidence");
      expect(draft?.conflictCount ?? 0).toBeGreaterThan(0);
    }
  });

  it("never flags a ground-truth same-person pair as conflicting evidence", () => {
    for (const [a, b] of answerKey.expected_links.same_person) {
      const pairKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      expect(draftByPair.get(pairKey)?.reviewLabel, pairKey).not.toBe("conflicting_evidence");
    }
  });

  it("flags conflict-bearing unresolved pairs and keeps all unresolved pairs provisional", () => {
    const conflictBearing = new Set(["D2|D8", "D5|D8", "D6|D8"]);

    for (const [a, b] of answerKey.expected_links.unresolved) {
      const pairKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      const draft = draftByPair.get(pairKey);
      expect(draft, pairKey).toBeDefined();
      if (draft === undefined) continue;
      if (conflictBearing.has(pairKey)) {
        expect(draft.rankingBreakdown.groups.relationship.state).toBe("conflict");
        expect(draft.reviewLabel).toBe("conflicting_evidence");
      } else {
        expect(draft.rankingBreakdown.groups.relationship.state).toBe("missing");
        expect(draft.reviewLabel).not.toBe("conflicting_evidence");
      }
    }
  });

  it("counts conflicts consistently with the state vector", () => {
    for (const [pairKey, draft] of draftByPair) {
      const expectedStates = answerKey.expected_attribute_states[pairKey];
      if (expectedStates === undefined) continue;
      const expectedConflicts = ATTRIBUTE_GROUPS.filter(
        (group) => expectedStates[group] === "conflict",
      ).length;
      expect(draft.conflictCount, pairKey).toBe(expectedConflicts);
    }
  });

  it("is deterministic: two runs produce identical drafts", () => {
    const secondRun = buildCandidateDrafts(snapshot.mentions);
    expect(JSON.stringify(secondRun)).toBe(JSON.stringify(drafts));
  });

  it("gives the key evidence pairs the documented methods", () => {
    const d1d2 = draftByPair.get("D1|D2")?.rankingBreakdown.groups;
    expect(d1d2?.name.method).toBe("name_transliteration");
    expect(d1d2?.dob.method).toBe("date_calendar_converted");
    expect(d1d2?.place.method).toBe("place_transliteration");

    const d1d3 = draftByPair.get("D1|D3")?.rankingBreakdown.groups;
    expect(d1d3?.name.method).toBe("name_exact");
    expect(d1d3?.document_id.method).toBe("identifier_exact");

    const d1d4 = draftByPair.get("D1|D4")?.rankingBreakdown.groups;
    expect(d1d4?.name.method).toBe("name_initial_surname");
    expect(d1d4?.dob.method).toBe("date_partial_compatible");
  });
});
