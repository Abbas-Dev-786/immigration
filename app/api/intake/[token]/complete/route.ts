/** Complete a public intake, generate a grounded summary, and preserve answers on failure. */

import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { appendCaseEvent } from "@/lib/audit"
import {
  getActiveIntakeSession,
  listIntakeAnswers,
  updateIntakeSession,
} from "@/lib/data/intakes"
import {
  INTAKE_COMPLETE_RATE_LIMIT,
  INTAKE_RATE_WINDOW_MS,
} from "@/lib/constants"
import { AppError } from "@/lib/errors"
import { summarizeIntake } from "@/lib/inference/intake-summary"
import { findMissingRequiredQuestions } from "@/lib/intake/answers"
import { getPlaybook } from "@/lib/playbooks/catalog"
import { hashPortalToken } from "@/lib/portal/tokens"
import { intakeCompleteRateLimiter } from "@/lib/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"
import type { IntakeCompleteResponse, Json } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 120

export async function POST(
  _request: NextRequest,
  context: RouteParams<{ token: string }>
): Promise<Response> {
  try {
    const { token } = await context.params
    const forwardedFor = _request.headers
      .get("x-forwarded-for")
      ?.split(",")[0]
      ?.trim()
    const clientKey =
      forwardedFor && forwardedFor.length > 0 ? forwardedFor : "unknown"
    const rateDecision = intakeCompleteRateLimiter.check(
      `${hashPortalToken(token)}:${clientKey}`,
      { limit: INTAKE_COMPLETE_RATE_LIMIT, windowMs: INTAKE_RATE_WINDOW_MS }
    )
    if (!rateDecision.allowed) {
      throw new AppError("RATE_LIMITED", {
        message: "Too many completion attempts. Wait a moment and try again.",
        details: {
          retryAfterSeconds: Math.ceil(rateDecision.retryAfterMs / 1000),
        },
      })
    }
    const admin = createAdminClient()
    const session = await getActiveIntakeSession(admin, token)
    if (session === null) {
      throw new AppError("NOT_FOUND", {
        message: "This intake link is invalid, expired, or has been replaced.",
      })
    }

    const playbook = getPlaybook(session.playbook_key, session.playbook_version)
    if (playbook === null) {
      throw new AppError("NOT_FOUND", {
        message: "The playbook for this intake is no longer available.",
      })
    }

    const answers = await listIntakeAnswers(admin, session.id)
    const answerMap: Record<string, string> = {}
    for (const answer of answers)
      answerMap[answer.question_key] = answer.answer_text

    const missingQuestionKeys = findMissingRequiredQuestions(
      playbook,
      answerMap
    )
    if (missingQuestionKeys.length > 0) {
      throw new AppError("VALIDATION_ERROR", {
        message:
          "Answer all required questions before completing the interview.",
        details: { missingQuestionKeys },
      })
    }

    const summaryResult = await summarizeIntake({
      playbook,
      answers: answerMap,
    })
    const updated = await updateIntakeSession(admin, session.id, {
      status: "completed",
      completed_at: new Date().toISOString(),
      summary:
        summaryResult.summary === null
          ? null
          : (JSON.parse(JSON.stringify(summaryResult.summary)) as Json),
      summary_status: summaryResult.status,
      summary_cited_keys: [...summaryResult.citedQuestionKeys],
      summary_reason: summaryResult.reason,
    })

    await appendCaseEvent(admin, {
      caseId: session.case_id,
      eventType: "intake_completed",
      actorId: null,
      payload: {
        sessionId: session.id,
        answerCount: answers.length,
        summaryStatus: summaryResult.status,
        citedQuestionCount: summaryResult.citedQuestionKeys.length,
      },
    })

    const body: IntakeCompleteResponse = {
      session: updated,
      answers,
      summary: summaryResult,
    }
    return jsonResponse(body)
  } catch (error) {
    return errorResponse(error)
  }
}
