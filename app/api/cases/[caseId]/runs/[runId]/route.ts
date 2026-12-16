/**
 * GET /api/cases/[caseId]/runs/[runId] — run status with per-document state
 * (polling fallback when the SSE stream is unavailable).
 */

import type { NextRequest } from "next/server";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse, jsonResponse } from "@/lib/api/response";
import { requireCaseOwner } from "@/lib/auth";
import { listDocuments } from "@/lib/data/documents";
import { AppError } from "@/lib/errors";
import type { RunDetailResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: RouteParams<{ caseId: string; runId: string }>,
): Promise<Response> {
  try {
    const { caseId, runId } = await context.params;
    const { supabase } = await requireCaseOwner(caseId);

    const { data: run, error } = await supabase
      .from("processing_runs")
      .select("*")
      .eq("case_id", caseId)
      .eq("id", runId)
      .maybeSingle();

    if (error) {
      throw new AppError("DB_ERROR", { message: "Could not load the processing run.", cause: error });
    }
    if (run === null) {
      throw new AppError("NOT_FOUND", { message: "The requested run was not found." });
    }

    const documents = await listDocuments(supabase, caseId);
    const body: RunDetailResponse = { run, documents };
    return jsonResponse(body);
  } catch (error) {
    return errorResponse(error);
  }
}
