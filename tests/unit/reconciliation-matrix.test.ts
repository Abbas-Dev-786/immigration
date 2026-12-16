import { describe, expect, it } from "vitest";

import answerKeyRaw from "../../fixtures/answer-key.json";
import liveSnapshotRaw from "../fixtures/extraction-snapshot-live.json";
import snapshotRaw from "../fixtures/extraction-snapshot.json";
import { buildCandidateDrafts } from "@/lib/reconciliation/candidates";
import { ATTRIBUTE_GROUPS, type AttributeGroup } from "@/lib/reconciliation/config";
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

const answerKey = answerKeyRaw as unknown as AnswerKey;

const SNAPSHOTS: ReadonlyArray<{
  readonly name: string;
  readonly mentions: readonly ComparisonMention[];
}> = [
  {
    name: "answer-key snapshot",
    mentions: (snapshotRaw as unknown as SnapshotFile).mentions,
  },
  {
    name: "live extraction variance",
    mentions: (liveSnapshotRaw as unknown as SnapshotFile).mentions,
  },
];

function canonicalPair(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

describe.each(SNAPSHOTS)("reconciliation matrix — $name", ({ mentions }) => {
  const drafts = buildCandidateDrafts(mentions);
  const draftByPair = new Map<string, (typeof drafts)[number]>(
    drafts.map((draft) => [`${draft.mentionAId}|${draft.mentionBId}`, draft] as const),
  );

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
      const draft = draftByPair.get(canonicalPair(a, b));
      expect(draft?.reviewLabel, canonicalPair(a, b)).toBe("conflicting_evidence");
      expect(draft?.conflictCount ?? 0).toBeGreaterThan(0);
    }
  });

  it("never flags a ground-truth same-person pair as conflicting evidence", () => {
    for (const [a, b] of answerKey.expected_links.same_person) {
      expect(draftByPair.get(canonicalPair(a, b))?.reviewLabel, canonicalPair(a, b)).not.toBe(
        "conflicting_evidence",
      );
    }
  });

  it("flags conflict-bearing unresolved pairs and keeps all unresolved pairs provisional", () => {
    const conflictBearing = new Set(["D2|D8", "D5|D8", "D6|D8"]);

    for (const [a, b] of answerKey.expected_links.unresolved) {
      const pairKey = canonicalPair(a, b);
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
    const secondRun = buildCandidateDrafts(mentions);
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

describe("live extraction variance regressions", () => {
  const mentions = (liveSnapshotRaw as unknown as SnapshotFile).mentions;
  const drafts = buildCandidateDrafts(mentions);
  const draftByPair = new Map<string, (typeof drafts)[number]>(
    drafts.map((draft) => [`${draft.mentionAId}|${draft.mentionBId}`, draft] as const),
  );

  it("treats D3's address place fact as compatible with Kabul (component subset), not a conflict", () => {
    for (const pairKey of ["D1|D3", "D2|D3", "D3|D5", "D3|D6", "D3|D8"]) {
      const draft = draftByPair.get(pairKey);
      expect(draft?.rankingBreakdown.groups.place.state, pairKey).toBe("agree");
      expect(draft?.conflictCount, pairKey).toBe(0);
    }
  });

  it("keeps D7's country-only place fact non-conflicting while the Herat comparison conflicts", () => {
    const d1d7 = draftByPair.get("D1|D7");
    expect(d1d7?.rankingBreakdown.groups.place.state).toBe("conflict");
    expect(d1d7?.conflictCount).toBe(3);
  });
});
