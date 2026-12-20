/** Generate grounded, factual follow-up questions for a client's intake answers. */

import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { appendCaseEvent } from "@/lib/audit"
import { requireCaseOwner } from "@/lib/auth"
import {
  CASE_AI_RATE_LIMIT,
  CASE_AI_RATE_WINDOW_MS,
} from "@/lib/constants"
import { insertIntakeFollowUpRound } from "@/lib/data/follow-ups"
import { listIntakeAnswers, listIntakeSessions } from "@/lib/data/intakes"
import { AppError } from "@/lib/errors"
import { generateIntakeFollowUps } from "@/lib/inference/intake-follow-ups"
import { getPlaybook } from "@/lib/playbooks/catalog"
import { caseAiRateLimiter } from "@/lib/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"
import type { IntakeFollowUpResponse, Json } from "@/lib/types"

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
    const { user, supabase, caseRow } = await requireCaseOwner(caseId)

    const rate = caseAiRateLimiter.check(`follow-ups:${user.id}`, {
      limit: CASE_AI_RATE_LIMIT,
      windowMs: CASE_AI_RATE_WINDOW_MS,
    })
    if (!rate.allowed) {
      throw new AppError("RATE_LIMITED", {
        message: "Too many follow-up requests. Wait a moment and try again.",
        details: {
          retryAfterSeconds: Math.ceil(rate.retryAfterMs / 1000),
        },
      })
    }

    const sessions = await listIntakeSessions(supabase, caseId)
    let session = null
    let answers: Awaited<ReturnType<typeof listIntakeAnswers>> = []
    for (const candidate of sessions) {
      const candidateAnswers = await listIntakeAnswers(supabase, candidate.id)
      if (candidateAnswers.length > 0) {
        session = candidate
        answers = candidateAnswers
        break
      }
    }
    if (session === null) {
      throw new AppError("VALIDATION_ERROR", {
        message:
          "Save at least one client answer before generating adaptive follow-ups.",
      })
    }

    const playbook =
      getPlaybook(session.playbook_key, session.playbook_version) ??
      getPlaybook(caseRow.playbook_key, caseRow.playbook_version)
    if (playbook === null) {
      throw new AppError("NOT_FOUND", {
        message: "The playbook for this intake is no longer available.",
      })
    }

    const answerMap: Record<string, string> = {}
    for (const answer of answers) {
      answerMap[answer.question_key] = answer.answer_text
    }
    const result = await generateIntakeFollowUps({
      playbook,
      answers: answerMap,
    })

    const admin = createAdminClient()
    const round = await insertIntakeFollowUpRound(admin, {
      case_id: caseId,
      intake_session_id: session.id,
      status: result.status,
      follow_ups: toJson(result.followUps),
      cited_question_keys: [...result.citedQuestionKeys],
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
      eventType: "intake_follow_ups_generated",
      actorId: user.id,
      payload: {
        roundId: round.id,
        status: result.status,
        followUpCount: result.followUps.length,
        citedQuestionCount: result.citedQuestionKeys.length,
      },
    })

    const body: IntakeFollowUpResponse = { round }
    return jsonResponse(body, { status: 201 })
  } catch (error) {
    return errorResponse(error)
  }
}
