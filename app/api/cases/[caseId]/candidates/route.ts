/**
 * GET /api/cases/[caseId]/candidates — candidate matches with evidence,
 * mention summaries and review history (RLS scoped; read-only).
 */

import type { NextRequest } from "next/server";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse, jsonResponse } from "@/lib/api/response";
import { requireCaseOwner } from "@/lib/auth";
import { listCandidatesForCase } from "@/lib/data/candidates";
import type { CandidatesResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>,
): Promise<Response> {
  try {
    const { caseId } = await context.params;
    const { supabase } = await requireCaseOwner(caseId);
    const candidates = await listCandidatesForCase(supabase, caseId);
    const body: CandidatesResponse = { candidates };
    return jsonResponse(body);
  } catch (error) {
    return errorResponse(error);
  }
}
