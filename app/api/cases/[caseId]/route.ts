/**
 * Single case endpoints.
 *   GET    /api/cases/[caseId] — case summary (documents, latest run, counts)
 *   DELETE /api/cases/[caseId] — remove stored objects and delete the case
 */

import type { NextRequest } from "next/server";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse, jsonResponse, noContentResponse } from "@/lib/api/response";
import { requireCaseOwner } from "@/lib/auth";
import { countCandidates } from "@/lib/data/candidates";
import { deleteCase } from "@/lib/data/cases";
import { listDocuments } from "@/lib/data/documents";
import { getLatestRun } from "@/lib/data/runs";
import { removeCaseObjects } from "@/lib/data/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CaseSummaryResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>,
): Promise<Response> {
  try {
    const { caseId } = await context.params;
    const { supabase, caseRow } = await requireCaseOwner(caseId);

    const [documents, latestRun, candidates] = await Promise.all([
      listDocuments(supabase, caseId),
      getLatestRun(supabase, caseId),
      countCandidates(supabase, caseId),
    ]);

    const body: CaseSummaryResponse = {
      case: caseRow,
      documents,
      latestRun,
      counts: { documents: documents.length, candidates },
    };
    return jsonResponse(body);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>,
): Promise<Response> {
  try {
    const { caseId } = await context.params;
    const { user, supabase } = await requireCaseOwner(caseId);
    const admin = createAdminClient();

    // Remove stored objects first; if storage cleanup fails the case stays
    // intact so the user can retry the deletion.
    await removeCaseObjects(admin, user.id, caseId);
    await deleteCase(supabase, caseId);

    return noContentResponse();
  } catch (error) {
    return errorResponse(error);
  }
}
