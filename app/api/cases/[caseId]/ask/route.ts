/** Grounded, case-scoped Q&A with validated source citations. */

import type { NextRequest } from "next/server"
import { z } from "zod"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { parseJsonBody } from "@/lib/api/validation"
import { buildCaseSources } from "@/lib/ask/context"
import { appendCaseEvent } from "@/lib/audit"
import { requireCaseOwner } from "@/lib/auth"
import {
  CASE_AI_RATE_LIMIT,
  CASE_AI_RATE_WINDOW_MS,
} from "@/lib/constants"
import { insertCaseQuestion } from "@/lib/data/case-questions"
import { listChecklistItems } from "@/lib/data/checklists"
import { listDocuments } from "@/lib/data/documents"
import { listIntakeAnswers, listIntakeSessions } from "@/lib/data/intakes"
import {
  listCaseMentionsWithFacts,
  toMentionWithFacts,
} from "@/lib/data/mentions"
import { listQaFindings } from "@/lib/data/qa"
import { AppError } from "@/lib/errors"
import { answerCaseQuestion } from "@/lib/inference/ask-case"
import { getPlaybook } from "@/lib/playbooks/catalog"
import { caseAiRateLimiter } from "@/lib/rate-limit"
import { createAdminClient } from "@/lib/supabase/admin"
import type { AskCaseResponse, Json } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 120

const questionSchema = z.strictObject({
  question: z.string().trim().min(3).max(500),
})

function toJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json
}

export async function POST(
  request: NextRequest,
  context: RouteParams<{ caseId: string }>
): Promise<Response> {
  try {
    const { caseId } = await context.params
    const { user, supabase, caseRow } = await requireCaseOwner(caseId)
    const input = await parseJsonBody(request, questionSchema)

    const rate = caseAiRateLimiter.check(`ask:${user.id}`, {
      limit: CASE_AI_RATE_LIMIT,
      windowMs: CASE_AI_RATE_WINDOW_MS,
    })
    if (!rate.allowed) {
      throw new AppError("RATE_LIMITED", {
        message: "Too many case questions. Wait a moment and try again.",
        details: {
          retryAfterSeconds: Math.ceil(rate.retryAfterMs / 1000),
        },
      })
    }

    const [documents, mentionRows, checklistItems, qaFindings, sessions] =
      await Promise.all([
        listDocuments(supabase, caseId),
        listCaseMentionsWithFacts(supabase, caseId),
        listChecklistItems(supabase, caseId),
        listQaFindings(supabase, caseId),
        listIntakeSessions(supabase, caseId),
      ])
    const latestSession = sessions[0] ?? null
    const answers =
      latestSession === null
        ? []
        : await listIntakeAnswers(supabase, latestSession.id)
    const sources = buildCaseSources({
      playbook: getPlaybook(caseRow.playbook_key, caseRow.playbook_version),
      answers,
      documents,
      mentions: toMentionWithFacts(mentionRows, documents),
      checklistItems,
      qaFindings,
    })

    const result = await answerCaseQuestion({
      question: input.question,
      sources,
    })
    const admin = createAdminClient()
    const record = await insertCaseQuestion(admin, {
      case_id: caseId,
      question: input.question,
      status: result.status,
      answer: result.answer,
      citations: toJson(result.citations),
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
      eventType: "case_question_answered",
      actorId: user.id,
      payload: {
        questionId: record.id,
        status: result.status,
        citationCount: result.citations.length,
      },
    })

    const body: AskCaseResponse = { question: record }
    return jsonResponse(body, { status: 201 })
  } catch (error) {
    return errorResponse(error)
  }
}
