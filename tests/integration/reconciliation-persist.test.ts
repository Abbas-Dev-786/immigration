import { describe, expect, it } from "vitest";

import snapshotRaw from "../fixtures/extraction-snapshot.json";
import { buildCandidateDrafts, type CandidateDraft } from "@/lib/reconciliation/candidates";
import type { ComparisonMention } from "@/lib/reconciliation/compare";
import {
  persistReconciliation,
  type CandidateUpsertValues,
  type ExistingCandidateSummary,
  type ReconciliationStore,
} from "@/lib/reconciliation/persist";
import type {
  CandidateMatchUpdate,
  Json,
  MatchEvidenceInsert,
  ReviewStatus,
} from "@/lib/supabase/database.types";

interface SnapshotFile {
  readonly mentions: readonly ComparisonMention[];
}

const snapshot = snapshotRaw as unknown as SnapshotFile;

interface StoredCandidate {
  readonly id: string;
  readonly mentionAId: string;
  readonly mentionBId: string;
  reviewStatus: ReviewStatus;
  explanationStatus: string;
  explanationFactIds: string[];
  rankingScore: number;
  rankingBreakdown: Json;
  reviewLabel: string;
  conflictCount: number;
}

class InMemoryReconciliationStore implements ReconciliationStore {
  private counter = 0;
  readonly candidates = new Map<string, StoredCandidate>();
  readonly evidence = new Map<string, MatchEvidenceInsert[]>();

  async listExistingCandidates(_caseId: string): Promise<ExistingCandidateSummary[]> {
    void _caseId;
    return [...this.candidates.values()].map((candidate) => ({
      id: candidate.id,
      mentionAId: candidate.mentionAId,
      mentionBId: candidate.mentionBId,
      reviewStatus: candidate.reviewStatus,
      explanationStatus: candidate.explanationStatus,
      explanationFactIds: [...candidate.explanationFactIds],
    }));
  }

  async insertCandidate(values: CandidateUpsertValues): Promise<{ readonly id: string }> {
    this.counter += 1;
    const id = `candidate-${String(this.counter)}`;
    this.candidates.set(id, {
      id,
      mentionAId: values.mentionAId,
      mentionBId: values.mentionBId,
      reviewStatus: "needs_review",
      explanationStatus: "not_generated",
      explanationFactIds: [],
      rankingScore: values.rankingScore,
      rankingBreakdown: values.rankingBreakdown,
      reviewLabel: values.reviewLabel,
      conflictCount: values.conflictCount,
    });
    return { id };
  }

  async updateCandidate(candidateId: string, patch: CandidateMatchUpdate): Promise<void> {
    const current = this.candidates.get(candidateId);
    if (current === undefined) return;
    this.candidates.set(candidateId, {
      ...current,
      rankingScore: patch.ranking_score ?? current.rankingScore,
      rankingBreakdown: patch.ranking_breakdown ?? current.rankingBreakdown,
      reviewLabel: patch.review_label ?? current.reviewLabel,
      conflictCount: patch.conflict_count ?? current.conflictCount,
      explanationStatus: patch.explanation_status ?? current.explanationStatus,
      explanationFactIds:
        patch.explanation_fact_ids !== undefined
          ? [...patch.explanation_fact_ids]
          : current.explanationFactIds,
    });
  }

  async deleteCandidate(candidateId: string): Promise<void> {
    this.candidates.delete(candidateId);
    this.evidence.delete(candidateId);
  }

  async replaceEvidence(candidateId: string, rows: readonly MatchEvidenceInsert[]): Promise<void> {
    this.evidence.set(
      candidateId,
      rows.map((row) => ({ ...row })),
    );
  }

  setReviewStatus(candidateId: string, status: ReviewStatus): void {
    const current = this.candidates.get(candidateId);
    if (current !== undefined) this.candidates.set(candidateId, { ...current, reviewStatus: status });
  }

  setExplanation(candidateId: string, status: string, factIds: readonly string[]): void {
    const current = this.candidates.get(candidateId);
    if (current !== undefined) {
      this.candidates.set(candidateId, {
        ...current,
        explanationStatus: status,
        explanationFactIds: [...factIds],
      });
    }
  }

  findCandidateByPair(mentionAId: string, mentionBId: string): StoredCandidate | undefined {
    return [...this.candidates.values()].find(
      (candidate) => candidate.mentionAId === mentionAId && candidate.mentionBId === mentionBId,
    );
  }
}

function draftsFor(documentIds: readonly string[]): CandidateDraft[] {
  const mentions = snapshot.mentions.filter((mention) => documentIds.includes(mention.id));
  return buildCandidateDrafts(mentions);
}

describe("persistReconciliation", () => {
  it("inserts candidates with five evidence rows each and reports conflicts", async () => {
    const store = new InMemoryReconciliationStore();
    const drafts = draftsFor(["D1", "D2", "D3"]);

    const summary = await persistReconciliation(store, { caseId: "case-1", drafts });

    expect(summary).toEqual({ candidates: 3, conflicts: 0 });
    expect(store.candidates.size).toBe(3);

    const candidate = store.findCandidateByPair("D1", "D2");
    expect(candidate?.reviewStatus).toBe("needs_review");
    expect(candidate?.rankingScore).toBe(81.3);
    expect(candidate?.reviewLabel).toBe("high_support_needs_review");

    const evidence = candidate !== undefined ? store.evidence.get(candidate.id) ?? [] : [];
    expect(evidence).toHaveLength(5);
    expect(evidence.map((row) => row.attribute_type).sort()).toEqual([
      "dob",
      "document_id",
      "name",
      "place",
      "relationship",
    ]);
  });

  it("counts candidates with at least one conflict group", async () => {
    const store = new InMemoryReconciliationStore();
    const summary = await persistReconciliation(store, {
      caseId: "case-1",
      drafts: draftsFor(["D1", "D2", "D7"]),
    });

    expect(summary.candidates).toBe(3);
    expect(summary.conflicts).toBe(2); // D1|D7 and D2|D7

    const lookalike = store.findCandidateByPair("D1", "D7");
    expect(lookalike?.reviewLabel).toBe("conflicting_evidence");
    expect(lookalike?.conflictCount).toBe(3);
  });

  it("preserves review status and replaces evidence on re-run", async () => {
    const store = new InMemoryReconciliationStore();
    const drafts = draftsFor(["D1", "D2"]);

    await persistReconciliation(store, { caseId: "case-1", drafts });
    const candidate = store.findCandidateByPair("D1", "D2");
    expect(candidate).toBeDefined();
    if (candidate === undefined) return;

    store.setReviewStatus(candidate.id, "accepted_by_reviewer");

    await persistReconciliation(store, { caseId: "case-1", drafts });

    expect(store.candidates.size).toBe(1);
    const after = store.findCandidateByPair("D1", "D2");
    expect(after?.id).toBe(candidate.id);
    expect(after?.reviewStatus).toBe("accepted_by_reviewer");
    expect(store.evidence.get(candidate.id) ?? []).toHaveLength(5); // replaced, not duplicated
  });

  it("keeps a valid explanation when all cited fact IDs still belong to the pair", async () => {
    const store = new InMemoryReconciliationStore();
    const drafts = draftsFor(["D1", "D2"]);

    await persistReconciliation(store, { caseId: "case-1", drafts });
    const candidate = store.findCandidateByPair("D1", "D2");
    if (candidate === undefined) throw new Error("candidate missing");

    store.setExplanation(candidate.id, "valid", ["D1:name", "D2:name"]);
    await persistReconciliation(store, { caseId: "case-1", drafts });

    const after = store.findCandidateByPair("D1", "D2");
    expect(after?.explanationStatus).toBe("valid");
    expect(after?.explanationFactIds).toEqual(["D1:name", "D2:name"]);
  });

  it("resets an explanation whose citations no longer belong to the pair", async () => {
    const store = new InMemoryReconciliationStore();
    const drafts = draftsFor(["D1", "D2"]);

    await persistReconciliation(store, { caseId: "case-1", drafts });
    const candidate = store.findCandidateByPair("D1", "D2");
    if (candidate === undefined) throw new Error("candidate missing");

    store.setExplanation(candidate.id, "valid", ["D1:name", "D3:name"]);
    await persistReconciliation(store, { caseId: "case-1", drafts });

    const after = store.findCandidateByPair("D1", "D2");
    expect(after?.explanationStatus).toBe("not_generated");
    expect(after?.explanationFactIds).toEqual([]);
  });

  it("deletes candidates whose mention pair no longer exists", async () => {
    const store = new InMemoryReconciliationStore();
    await persistReconciliation(store, { caseId: "case-1", drafts: draftsFor(["D1", "D2", "D3"]) });
    expect(store.candidates.size).toBe(3);

    await persistReconciliation(store, { caseId: "case-1", drafts: draftsFor(["D1", "D2"]) });

    expect(store.candidates.size).toBe(1);
    expect(store.findCandidateByPair("D1", "D2")).toBeDefined();
    expect(store.findCandidateByPair("D1", "D3")).toBeUndefined();
    expect(store.findCandidateByPair("D2", "D3")).toBeUndefined();
  });
});
