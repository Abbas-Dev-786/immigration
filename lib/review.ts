/**
 * Human review state machine + append-only audit trail (TDD §12).
 *
 * States:  needs_review → accepted_by_reviewer | rejected_by_reviewer | deferred
 * Actions: accepted | rejected | deferred | reopened (→ needs_review)
 *
 * A decision change is always a new appended `review_events` row; a transition
 * to the current state is rejected with `NO_OP_TRANSITION`. Accepting a link
 * records a human-approved relationship between mentions — it never creates a
 * verified identity.
 */

import "server-only";

import { appendCaseEvent, type AppendCaseEventInput, type CaseEventType } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";
import type {
  ReviewAction,
  ReviewEventInsert,
  ReviewEventRow,
  ReviewStatus,
} from "@/lib/supabase/database.types";

export const REVIEW_STATUS_BY_ACTION: Readonly<Record<ReviewAction, ReviewStatus>> = {
  accepted: "accepted_by_reviewer",
  rejected: "rejected_by_reviewer",
  deferred: "deferred",
  reopened: "needs_review",
};

const REVIEW_EVENT_TYPE_BY_ACTION: Readonly<Record<ReviewAction, CaseEventType>> = {
  accepted: "review_accepted",
  rejected: "review_rejected",
  deferred: "review_deferred",
  reopened: "review_reopened",
};

export const MAX_REVIEW_NOTE_LENGTH = 1000;

/** Returns the next status for an action, rejecting no-op transitions. */
export function nextReviewStatus(current: ReviewStatus, action: ReviewAction): ReviewStatus {
  const next = REVIEW_STATUS_BY_ACTION[action];
  if (next === current) {
    throw new AppError("NO_OP_TRANSITION");
  }
  return next;
}

export interface ReviewActor {
  readonly id: string;
  readonly email: string | null;
}

export interface ReviewCandidateRecord {
  readonly id: string;
  readonly caseId: string;
  readonly reviewStatus: ReviewStatus;
}

export interface ReviewStore {
  getCandidate(candidateId: string): Promise<ReviewCandidateRecord | null>;
  updateReviewStatus(candidateId: string, status: ReviewStatus): Promise<void>;
  insertReviewEvent(event: ReviewEventInsert): Promise<ReviewEventRow>;
  appendCaseEvent(input: AppendCaseEventInput): Promise<void>;
}

export function createSupabaseReviewStore(admin: AdminSupabaseClient): ReviewStore {
  return {
    async getCandidate(candidateId: string): Promise<ReviewCandidateRecord | null> {
      const { data, error } = await admin
        .from("candidate_matches")
        .select("id, case_id, review_status")
        .eq("id", candidateId)
        .maybeSingle();

      if (error) {
        throw new AppError("DB_ERROR", { message: "Could not load the candidate.", cause: error });
      }
      if (data === null) return null;
      return { id: data.id, caseId: data.case_id, reviewStatus: data.review_status };
    },

    async updateReviewStatus(candidateId: string, status: ReviewStatus): Promise<void> {
      const { error } = await admin
        .from("candidate_matches")
        .update({ review_status: status })
        .eq("id", candidateId);

      if (error) {
        throw new AppError("DB_ERROR", {
          message: "Could not update the review status.",
          cause: error,
        });
      }
    },

    async insertReviewEvent(event: ReviewEventInsert): Promise<ReviewEventRow> {
      const { data, error } = await admin
        .from("review_events")
        .insert(event)
        .select("*")
        .single();

      if (error || data === null) {
        throw new AppError("DB_ERROR", {
          message: "Could not record the review event.",
          cause: error ?? undefined,
        });
      }
      return data;
    },

    async appendCaseEvent(input: AppendCaseEventInput): Promise<void> {
      await appendCaseEvent(admin, input);
    },
  };
}

export interface ApplyReviewParams {
  readonly candidateId: string;
  readonly actor: ReviewActor;
  readonly action: ReviewAction;
  readonly note: string | null;
}

export interface ApplyReviewResult {
  readonly candidateId: string;
  readonly previousStatus: ReviewStatus;
  readonly newStatus: ReviewStatus;
  readonly event: ReviewEventRow;
}

export async function applyReviewAction(
  store: ReviewStore,
  params: ApplyReviewParams,
): Promise<ApplyReviewResult> {
  const candidate = await store.getCandidate(params.candidateId);
  if (candidate === null) {
    throw new AppError("NOT_FOUND", { message: "The requested candidate was not found." });
  }

  const newStatus = nextReviewStatus(candidate.reviewStatus, params.action);
  await store.updateReviewStatus(candidate.id, newStatus);

  const trimmedNote = params.note === null ? "" : params.note.trim();
  const note = trimmedNote.length > 0 ? trimmedNote.slice(0, MAX_REVIEW_NOTE_LENGTH) : null;

  const event = await store.insertReviewEvent({
    candidate_match_id: candidate.id,
    actor_id: params.actor.id,
    actor_email: params.actor.email,
    action: params.action,
    note,
    previous_status: candidate.reviewStatus,
    new_status: newStatus,
  });

  await store.appendCaseEvent({
    caseId: candidate.caseId,
    eventType: REVIEW_EVENT_TYPE_BY_ACTION[params.action],
    actorId: params.actor.id,
    payload: {
      candidateId: candidate.id,
      previousStatus: candidate.reviewStatus,
      newStatus,
      note,
    },
  });

  return {
    candidateId: candidate.id,
    previousStatus: candidate.reviewStatus,
    newStatus,
    event,
  };
}
