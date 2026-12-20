/** Run an immutable, citation-validated pre-submission Red Team review. */

import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { appendCaseEvent } from "@/lib/audit"
import { requireCaseOwner } from "@/lib/auth"
import {
  CASE_AI_RATE_LIMIT,
  CASE_AI_RATE_WINDOW_MS,
} from "@/lib/constants"
import { listChecklistItems } from "@/lib/data/checklists"
import { listQaFindings } from "@/lib/data/qa"
import { insertRedTeamReview } from "@/lib/data/red-team"
import { AppError } from "@/lib/errors"
import { runRedTeamReview } from "@/lib/inference/red-team"
import { buildRedTeamContext } from "@/lib/red-team/context"
import { caseAiRateLimiter } from "@/lib/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Json, RedTeamReviewResponse } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 120

function toJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json
}

export async function POST(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>
): Promise<Response> {
  try {
    const { caseId } = await context.params
    const { user, supabase } = await requireCaseOwner(caseId)

    const rate = caseAiRateLimiter.check(`red-team:${user.id}`, {
      limit: CASE_AI_RATE_LIMIT,
      windowMs: CASE_AI_RATE_WINDOW_MS,
    })
    if (!rate.allowed) {
      throw new AppError("RATE_LIMITED", {
        message: "Too many Red Team requests. Wait a moment and try again.",
        details: {
          retryAfterSeconds: Math.ceil(rate.retryAfterMs / 1000),
        },
      })
    }

    const [checklistItems, qaFindings] = await Promise.all([
      listChecklistItems(supabase, caseId),
      listQaFindings(supabase, caseId),
    ])
    const redTeamContext = buildRedTeamContext({
      checklistItems,
      qaFindings,
    })
    if (redTeamContext.sources.length === 0) {
      throw new AppError("VALIDATION_ERROR", {
        message:
          "Create a checklist or run QA checks before running a Red Team review.",
      })
    }

    const result = await runRedTeamReview({
      sources: redTeamContext.sources,
      advocateSourceIds: redTeamContext.advocateSourceIds,
      challengerSourceIds: redTeamContext.challengerSourceIds,
    })
    const admin = createAdminClient()
    const review = await insertRedTeamReview(admin, {
      case_id: caseId,
      status: result.status,
      advocate_summary: result.advocateSummary,
      challenger_summary: result.challengerSummary,
      advocate_citation_ids: [...result.advocateCitationIds],
      challenger_citation_ids: [...result.challengerCitationIds],
      reason: result.reason,
      model_id: result.modelId,
      prompt_version: result.promptVersion,
      schema_version: result.schemaVersion,
      duration_ms: result.durationMs,
      attempts: result.attempts,
      usage: result.usage === null ? null : toJson(result.usage),
      created_by: user.id,
    })
    await appendCaseEvent(admin, {
      caseId,
      eventType: "red_team_completed",
      actorId: user.id,
      payload: {
        reviewId: review.id,
        status: result.status,
        advocateCitations: result.advocateCitationIds.length,
        challengerCitations: result.challengerCitationIds.length,
      },
    })

    const body: RedTeamReviewResponse = { review }
    return jsonResponse(body, { status: 201 })
  } catch (error) {
    return errorResponse(error)
  }
}
