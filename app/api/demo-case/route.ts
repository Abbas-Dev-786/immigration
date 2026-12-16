/**
 * Loads the eight-document synthetic demo packet into the signed-in user's
 * workspace as a new case.
 */

import { errorResponse, jsonResponse } from "@/lib/api/response";
import { requireUser } from "@/lib/auth";
import { loadSyntheticDemoCase } from "@/lib/pipeline/demo";
import { createAdminClient } from "@/lib/supabase/admin";
import type { DemoCaseResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(): Promise<Response> {
  try {
    const user = await requireUser();
    const admin = createAdminClient();
    const { caseId } = await loadSyntheticDemoCase(admin, user.id);

    const body: DemoCaseResponse = { caseId };
    return jsonResponse(body, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
