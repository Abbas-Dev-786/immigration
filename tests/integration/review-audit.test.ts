import { describe, expect, it } from "vitest";

import type { AppendCaseEventInput } from "@/lib/audit";
import { isAppError } from "@/lib/errors";
import {
  applyReviewAction,
  type ReviewStore,
} from "@/lib/review";
import type {
  ReviewEventInsert,
  ReviewEventRow,
  ReviewStatus,
} from "@/lib/supabase/database.types";

class InMemoryReviewStore implements ReviewStore {
  private eventCounter = 0;
  private readonly candidateStatus = new Map<string, { caseId: string; status: ReviewStatus }>();
  readonly events: ReviewEventRow[] = [];
  readonly caseEvents: AppendCaseEventInput[] = [];

  constructor(candidates: Record<string, { caseId: string; status: ReviewStatus }>) {
    for (const [id, value] of Object.entries(candidates)) {
      this.candidateStatus.set(id, value);
    }
  }

  async getCandidate(candidateId: string) {
    const entry = this.candidateStatus.get(candidateId);
    if (entry === undefined) return null;
    return { id: candidateId, caseId: entry.caseId, reviewStatus: entry.status };
  }

  async updateReviewStatus(candidateId: string, status: ReviewStatus): Promise<void> {
    const entry = this.candidateStatus.get(candidateId);
    if (entry !== undefined) entry.status = status;
  }

  async insertReviewEvent(event: ReviewEventInsert): Promise<ReviewEventRow> {
    this.eventCounter += 1;
    const row: ReviewEventRow = {
      id: `review-event-${String(this.eventCounter)}`,
      candidate_match_id: event.candidate_match_id,
      actor_id: event.actor_id,
      actor_email: event.actor_email ?? null,
      action: event.action,
      note: event.note ?? null,
      previous_status: event.previous_status,
      new_status: event.new_status,
      created_at: new Date(Date.UTC(2026, 11, 16, 10, 0, this.eventCounter)).toISOString(),
    };
    this.events.push(row);
    return row;
  }

  async appendCaseEvent(input: AppendCaseEventInput): Promise<void> {
    this.caseEvents.push(input);
  }

  currentStatus(candidateId: string): ReviewStatus | undefined {
    return this.candidateStatus.get(candidateId)?.status;
  }
}

const ACTOR = { id: "user-1", email: "caseworker@example.test" } as const;

describe("applyReviewAction (append-only review audit)", () => {
  it("accepts a candidate: updates status, appends a review event and a case event", async () => {
    const store = new InMemoryReviewStore({ "candidate-1": { caseId: "case-1", status: "needs_review" } });

    const result = await applyReviewAction(store, {
      candidateId: "candidate-1",
      actor: ACTOR,
      action: "accepted",
      note: "  Names, DOB and passport agree.  ",
    });

    expect(result.previousStatus).toBe("needs_review");
    expect(result.newStatus).toBe("accepted_by_reviewer");
    expect(store.currentStatus("candidate-1")).toBe("accepted_by_reviewer");

    expect(store.events).toHaveLength(1);
    expect(store.events[0]).toMatchObject({
      candidate_match_id: "candidate-1",
      actor_id: "user-1",
      actor_email: "caseworker@example.test",
      action: "accepted",
      note: "Names, DOB and passport agree.",
      previous_status: "needs_review",
      new_status: "accepted_by_reviewer",
    });

    expect(store.caseEvents).toHaveLength(1);
    expect(store.caseEvents[0]).toMatchObject({
      caseId: "case-1",
      eventType: "review_accepted",
      actorId: "user-1",
    });
    expect(store.caseEvents[0]?.payload).toMatchObject({
      candidateId: "candidate-1",
      previousStatus: "needs_review",
      newStatus: "accepted_by_reviewer",
    });
  });

  it("changing a decision appends a new event instead of overwriting", async () => {
    const store = new InMemoryReviewStore({ "candidate-1": { caseId: "case-1", status: "needs_review" } });

    await applyReviewAction(store, { candidateId: "candidate-1", actor: ACTOR, action: "deferred", note: null });
    await applyReviewAction(store, { candidateId: "candidate-1", actor: ACTOR, action: "rejected", note: "Lookalike record." });

    expect(store.events).toHaveLength(2);
    expect(store.events[0]).toMatchObject({ action: "deferred", previous_status: "needs_review", new_status: "deferred", note: null });
    expect(store.events[1]).toMatchObject({ action: "rejected", previous_status: "deferred", new_status: "rejected_by_reviewer", note: "Lookalike record." });
    expect(store.currentStatus("candidate-1")).toBe("rejected_by_reviewer");
    expect(store.caseEvents.map((event) => event.eventType)).toEqual(["review_deferred", "review_rejected"]);
  });

  it("rejects a no-op decision without appending anything", async () => {
    const store = new InMemoryReviewStore({ "candidate-1": { caseId: "case-1", status: "accepted_by_reviewer" } });

    try {
      await applyReviewAction(store, { candidateId: "candidate-1", actor: ACTOR, action: "accepted", note: null });
      throw new Error("Expected NO_OP_TRANSITION");
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) expect(error.code).toBe("NO_OP_TRANSITION");
    }

    expect(store.events).toHaveLength(0);
    expect(store.caseEvents).toHaveLength(0);
  });

  it("returns NOT_FOUND for a missing candidate", async () => {
    const store = new InMemoryReviewStore({});
    try {
      await applyReviewAction(store, { candidateId: "missing", actor: ACTOR, action: "accepted", note: null });
      throw new Error("Expected NOT_FOUND");
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) expect(error.code).toBe("NOT_FOUND");
    }
  });

  it("reopens a decided candidate back to needs_review", async () => {
    const store = new InMemoryReviewStore({ "candidate-1": { caseId: "case-1", status: "rejected_by_reviewer" } });

    const result = await applyReviewAction(store, {
      candidateId: "candidate-1",
      actor: ACTOR,
      action: "reopened",
      note: null,
    });

    expect(result.newStatus).toBe("needs_review");
    expect(store.currentStatus("candidate-1")).toBe("needs_review");
    expect(store.caseEvents[0]?.eventType).toBe("review_reopened");
  });
});
