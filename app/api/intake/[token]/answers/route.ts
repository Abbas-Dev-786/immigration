/** Save one answer for an active public intake session. */

import type { NextRequest } from "next/server"
import { z } from "zod"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { parseJsonBody } from "@/lib/api/validation"
import {
  INTAKE_ANSWER_RATE_LIMIT,
  INTAKE_RATE_WINDOW_MS,
} from "@/lib/constants"
import {
  getActiveIntakeSession,
  touchIntakeSession,
  upsertIntakeAnswer,
} from "@/lib/data/intakes"
import { AppError } from "@/lib/errors"
import { validateIntakeAnswer } from "@/lib/intake/answers"
import { getIntakeQuestion, getPlaybook } from "@/lib/playbooks/catalog"
import { hashPortalToken } from "@/lib/portal/tokens"
import { intakeAnswerRateLimiter } from "@/lib/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"
import type { IntakeAnswerResponse } from "@/lib/types"

export const runtime = "nodejs"

const answerSchema = z.strictObject({
  question_key: z.string().trim().min(1).max(100),
  answer: z.string().max(5000),
})

export async function POST(
  request: NextRequest,
  context: RouteParams<{ token: string }>
): Promise<Response> {
  try {
    const { token } = await context.params
    const forwardedFor = request.headers
      .get("x-forwarded-for")
      ?.split(",")[0]
      ?.trim()
    const clientKey =
      forwardedFor && forwardedFor.length > 0 ? forwardedFor : "unknown"
    const rateDecision = intakeAnswerRateLimiter.check(
      `${hashPortalToken(token)}:${clientKey}`,
      { limit: INTAKE_ANSWER_RATE_LIMIT, windowMs: INTAKE_RATE_WINDOW_MS }
    )
    if (!rateDecision.allowed) {
      throw new AppError("RATE_LIMITED", {
        message: "Too many interview saves. Wait a moment and try again.",
        details: {
          retryAfterSeconds: Math.ceil(rateDecision.retryAfterMs / 1000),
        },
      })
    }
    const input = await parseJsonBody(request, answerSchema)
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
    const question = getIntakeQuestion(playbook, input.question_key)
    if (question === null) {
      throw new AppError("VALIDATION_ERROR", {
        message: "That question does not belong to this interview.",
        details: { questionKey: input.question_key },
      })
    }

    const validation = validateIntakeAnswer(question, input.answer)
    if (!validation.valid) {
      throw new AppError("VALIDATION_ERROR", {
        message: "The answer is not valid for this question.",
        details: { reason: validation.reason, questionKey: question.key },
      })
    }

    const answer = await upsertIntakeAnswer(admin, {
      sessionId: session.id,
      questionKey: question.key,
      answerText: validation.value,
    })
    await touchIntakeSession(admin, session.id)

    const body: IntakeAnswerResponse = { answer }
    return jsonResponse(body)
  } catch (error) {
    return errorResponse(error)
  }
}
