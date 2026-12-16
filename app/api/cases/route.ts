/**
 * Case collection endpoints.
 *   GET  /api/cases  — list the signed-in user's cases (RLS scoped)
 *   POST /api/cases  — create a synthetic case
 */

import type { NextRequest } from "next/server";
import { z } from "zod";

import { errorResponse, jsonResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { appendCaseEvent } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from "@/lib/constants";
import { createCase, listCases } from "@/lib/data/cases";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { CaseCreateResponse, CaseListResponse } from "@/lib/types";

export const runtime = "nodejs";

const createCaseSchema = z.strictObject({
  title: z
    .string()
    .trim()
    .min(1, "Title is required.")
    .max(MAX_TITLE_LENGTH, `Title must be at most ${MAX_TITLE_LENGTH} characters.`),
  description: z
    .string()
    .trim()
    .max(MAX_DESCRIPTION_LENGTH, `Description must be at most ${MAX_DESCRIPTION_LENGTH} characters.`)
    .optional()
    .nullable(),
});

export async function GET(): Promise<Response> {
  try {
    await requireUser();
    const supabase = await createServerSupabaseClient();
    const cases = await listCases(supabase);

    const body: CaseListResponse = { cases };
    return jsonResponse(body);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const user = await requireUser();
    const input = await parseJsonBody(request, createCaseSchema);
    const admin = createAdminClient();

    const caseRow = await createCase(admin, user.id, {
      title: input.title,
      description: input.description ?? null,
    });

    await appendCaseEvent(admin, {
      caseId: caseRow.id,
      eventType: "case_created",
      actorId: user.id,
      payload: { title: caseRow.title },
    });

    const body: CaseCreateResponse = { case: caseRow };
    return jsonResponse(body, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
