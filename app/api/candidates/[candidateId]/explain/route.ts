/**
 * POST /api/candidates/[candidateId]/explain — (re)generate the grounded
 * explanation for one candidate. Returns the stored explanation state.
 */

import type { NextRequest } from "next/server";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse, jsonResponse } from "@/lib/api/response";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { regenerateCandidateExplanation } from "@/lib/pipeline/explain-run";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { ExplanationResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(
  _request: NextRequest,
  context: RouteParams<{ candidateId: string }>,
): Promise<Response> {
  try {
    const { candidateId } = await context.params;
    await requireUser();

    const supabase = await createServerSupabaseClient();
    const { data: visibleCandidate, error: candidateError } = await supabase
      .from("candidate_matches")
      .select("id, case_id")
      .eq("id", candidateId)
      .maybeSingle();

    if (candidateError) {
      throw new AppError("DB_ERROR", { message: "Could not load the candidate.", cause: candidateError });
    }
    if (visibleCandidate === null) {
      throw new AppError("NOT_FOUND", { message: "The requested candidate was not found." });
    }

    const admin = createAdminClient();
    const regenerated = await regenerateCandidateExplanation(
      admin,
      visibleCandidate.case_id,
      candidateId,
    );

    const response: ExplanationResponse = {
      candidate: {
        id: candidateId,
        explanation: regenerated.explanation,
        explanationFactIds: regenerated.explanationFactIds,
        explanationStatus: regenerated.explanationStatus,
      },
    };
    return jsonResponse(response);
  } catch (error) {
    return errorResponse(error);
  }
}
