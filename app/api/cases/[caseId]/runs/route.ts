/**
 * GET /api/cases/[caseId]/runs — processing run history, newest first.
 */

import type { NextRequest } from "next/server";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse, jsonResponse } from "@/lib/api/response";
import { requireCaseOwner } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import type { RunsResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>,
): Promise<Response> {
  try {
    const { caseId } = await context.params;
    const { supabase } = await requireCaseOwner(caseId);

    const { data, error } = await supabase
      .from("processing_runs")
      .select("*")
      .eq("case_id", caseId)
      .order("created_at", { ascending: false });

    if (error) {
      throw new AppError("DB_ERROR", { message: "Could not load processing runs.", cause: error });
    }

    const body: RunsResponse = { runs: data ?? [] };
    return jsonResponse(body);
  } catch (error) {
    return errorResponse(error);
  }
}
