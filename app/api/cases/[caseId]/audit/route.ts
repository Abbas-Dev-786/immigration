/**
 * GET /api/cases/[caseId]/audit — chronological case + review audit trail.
 */

import type { NextRequest } from "next/server";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse, jsonResponse } from "@/lib/api/response";
import { requireCaseOwner } from "@/lib/auth";
import { listAuditEvents } from "@/lib/data/audit";
import type { AuditResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>,
): Promise<Response> {
  try {
    const { caseId } = await context.params;
    const { user, supabase } = await requireCaseOwner(caseId);
    const events = await listAuditEvents(supabase, caseId, { id: user.id, email: user.email });
    const body: AuditResponse = { events };
    return jsonResponse(body);
  } catch (error) {
    return errorResponse(error);
  }
}
