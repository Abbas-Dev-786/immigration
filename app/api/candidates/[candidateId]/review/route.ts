/**
 * POST /api/candidates/[candidateId]/review — record a human review decision.
 *
 * Body: `{ action: "accepted" | "rejected" | "deferred" | "reopened", note?: string }`.
 * Decisions are append-only `review_events` rows; a transition to the current
 * state returns 409 `NO_OP_TRANSITION`.
 */

import type { NextRequest } from "next/server";
import { z } from "zod";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse, jsonResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import {
  applyReviewAction,
  createSupabaseReviewStore,
  MAX_REVIEW_NOTE_LENGTH,
} from "@/lib/review";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { ReviewActionResponse } from "@/lib/types";

export const runtime = "nodejs";

const reviewRequestSchema = z.strictObject({
  action: z.enum(["accepted", "rejected", "deferred", "reopened"]),
  note: z.string().max(MAX_REVIEW_NOTE_LENGTH).optional().nullable(),
});

export async function POST(
  request: NextRequest,
  context: RouteParams<{ candidateId: string }>,
): Promise<Response> {
  try {
    const { candidateId } = await context.params;
    const user = await requireUser();
    const body = await parseJsonBody(request, reviewRequestSchema);

    // Ownership check through the RLS-scoped client: the candidate is visible
    // only when its case belongs to the signed-in user.
    const supabase = await createServerSupabaseClient();
    const { data: visibleCandidate, error: candidateError } = await supabase
      .from("candidate_matches")
      .select("id")
      .eq("id", candidateId)
      .maybeSingle();

    if (candidateError) {
      throw new AppError("DB_ERROR", { message: "Could not load the candidate.", cause: candidateError });
    }
    if (visibleCandidate === null) {
      throw new AppError("NOT_FOUND", { message: "The requested candidate was not found." });
    }

    const admin = createAdminClient();
    const result = await applyReviewAction(createSupabaseReviewStore(admin), {
      candidateId,
      actor: { id: user.id, email: user.email },
      action: body.action,
      note: body.note ?? null,
    });

    const response: ReviewActionResponse = {
      candidate: { id: result.candidateId, reviewStatus: result.newStatus },
      event: {
        id: result.event.id,
        action: result.event.action,
        note: result.event.note,
        actorEmail: result.event.actor_email,
        previousStatus: result.event.previous_status,
        newStatus: result.event.new_status,
        createdAt: result.event.created_at,
      },
    };
    return jsonResponse(response);
  } catch (error) {
    return errorResponse(error);
  }
}
