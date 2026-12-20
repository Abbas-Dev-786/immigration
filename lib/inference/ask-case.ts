import "server-only"

import { ASK_CASE_PROMPT_VERSION } from "@/lib/constants"
import { isAppError } from "@/lib/errors"
import type { CaseCitation } from "@/lib/ask/types"
import {
  validateAskAnswer,
  type AskAnswerValidation,
} from "@/lib/ask/validation"
import { getServerEnv } from "@/lib/env/server"

import { chatJson } from "./fireworks"
import {
  buildCaseQuestionUserContent,
  CASE_QA_SYSTEM_PROMPT,
} from "./prompts"
import {
  CASE_ANSWER_JSON_SCHEMA,
  CASE_ANSWER_SCHEMA_VERSION,
} from "./schemas"
import type { ChatJsonResult, ChatMessage, FireworksUsage } from "./types"

export interface AnswerCaseQuestionInput {
  readonly question: string
  readonly sources: readonly CaseCitation[]
}

export interface AnswerCaseQuestionResult {
  readonly status: "answered" | "insufficient_evidence" | "rejected" | "not_generated"
  readonly answer: string | null
  readonly citations: readonly CaseCitation[]
  readonly reason: string | null
  readonly modelId: string
  readonly promptVersion: string
  readonly schemaVersion: string
  readonly durationMs: number | null
  readonly attempts: number | null
  readonly usage: FireworksUsage | null
}

function errorCode(error: unknown): string {
  return isAppError(error) ? error.code : "UNKNOWN"
}

function addUsage(
  first: FireworksUsage | null,
  second: FireworksUsage | null
): FireworksUsage | null {
  if (first === null && second === null) return null
  return {
    promptTokens:
      (first?.promptTokens ?? 0) + (second?.promptTokens ?? 0),
    completionTokens:
      (first?.completionTokens ?? 0) + (second?.completionTokens ?? 0),
    totalTokens: (first?.totalTokens ?? 0) + (second?.totalTokens ?? 0),
  }
}

function buildPayload(
  input: AnswerCaseQuestionInput
): Record<string, unknown> {
  return {
    question: input.question,
    allowed_source_ids: input.sources.map((source) => source.id),
    sources: input.sources.map((source) => ({
      id: source.id,
      kind: source.kind,
      label: source.label,
      excerpt: source.excerpt,
    })),
  }
}

function correctionMessage(
  reason: string,
  allowedSourceIds: readonly string[]
): string {
  return [
    `Your previous answer was rejected (${reason}).`,
    "Return the JSON again. Cite only source IDs from allowed_source_ids.",
    `allowed_source_ids: ${JSON.stringify(allowedSourceIds)}`,
    'Use status "insufficient_evidence" if the supplied sources cannot answer the question.',
    "Do not add facts that are not present in the supplied sources.",
    "Return only the JSON object.",
  ].join("\n")
}

function validResult(
  validation: Extract<AskAnswerValidation, { readonly valid: true }>,
  meta: {
    readonly modelId: string
    readonly durationMs: number
    readonly attempts: number
    readonly usage: FireworksUsage | null
  }
): AnswerCaseQuestionResult {
  return {
    status: validation.status,
    answer: validation.answer,
    citations: validation.citations,
    reason: null,
    modelId: meta.modelId,
    promptVersion: ASK_CASE_PROMPT_VERSION,
    schemaVersion: CASE_ANSWER_SCHEMA_VERSION,
    durationMs: meta.durationMs,
    attempts: meta.attempts,
    usage: meta.usage,
  }
}

function failedResult(
  status: "rejected" | "not_generated",
  reason: string,
  meta: {
    readonly modelId: string
    readonly durationMs: number | null
    readonly attempts: number | null
    readonly usage: FireworksUsage | null
  }
): AnswerCaseQuestionResult {
  return {
    status,
    answer: null,
    citations: [],
    reason,
    modelId: meta.modelId,
    promptVersion: ASK_CASE_PROMPT_VERSION,
    schemaVersion: CASE_ANSWER_SCHEMA_VERSION,
    durationMs: meta.durationMs,
    attempts: meta.attempts,
    usage: meta.usage,
  }
}

export async function answerCaseQuestion(
  input: AnswerCaseQuestionInput
): Promise<AnswerCaseQuestionResult> {
  const env = getServerEnv()
  const question = input.question.trim()

  if (input.sources.length === 0) {
    return {
      status: "insufficient_evidence",
      answer:
        "This case does not yet contain intake answers, extracted facts, checklist items, or QA findings to answer from.",
      citations: [],
      reason: "no_case_sources",
      modelId: env.FIREWORKS_MODEL_ID,
      promptVersion: ASK_CASE_PROMPT_VERSION,
      schemaVersion: CASE_ANSWER_SCHEMA_VERSION,
      durationMs: 0,
      attempts: 0,
      usage: null,
    }
  }

  const allowedSourceIds = input.sources.map((source) => source.id)
  const baseMessages: ChatMessage[] = [
    { role: "system", content: CASE_QA_SYSTEM_PROMPT },
    {
      role: "user",
      content: buildCaseQuestionUserContent(
        buildPayload({ question, sources: input.sources })
      ),
    },
  ]

  const callModel = async (
    messages: readonly ChatMessage[]
  ): Promise<ChatJsonResult> =>
    chatJson({
      schemaName: CASE_ANSWER_SCHEMA_VERSION,
      schema: CASE_ANSWER_JSON_SCHEMA,
      messages,
      maxTokens: 1536,
    })

  let firstCall: ChatJsonResult
  try {
    firstCall = await callModel(baseMessages)
  } catch (error) {
    return failedResult("not_generated", errorCode(error), {
      modelId: env.FIREWORKS_MODEL_ID,
      durationMs: null,
      attempts: null,
      usage: null,
    })
  }

  const firstValidation = validateAskAnswer(firstCall.json, input.sources)
  if (firstValidation.valid) {
    return validResult(firstValidation, {
      modelId: env.FIREWORKS_MODEL_ID,
      durationMs: firstCall.durationMs,
      attempts: firstCall.attempts,
      usage: firstCall.usage,
    })
  }

  let retryCall: ChatJsonResult
  try {
    retryCall = await callModel([
      ...baseMessages,
      { role: "assistant", content: firstCall.rawContent },
      {
        role: "user",
        content: correctionMessage(firstValidation.reason, allowedSourceIds),
      },
    ])
  } catch {
    return failedResult("rejected", firstValidation.reason, {
      modelId: env.FIREWORKS_MODEL_ID,
      durationMs: firstCall.durationMs,
      attempts: firstCall.attempts,
      usage: firstCall.usage,
    })
  }

  const retryValidation = validateAskAnswer(retryCall.json, input.sources)
  const meta = {
    modelId: env.FIREWORKS_MODEL_ID,
    durationMs: firstCall.durationMs + retryCall.durationMs,
    attempts: firstCall.attempts + retryCall.attempts,
    usage: addUsage(firstCall.usage, retryCall.usage),
  }
  if (!retryValidation.valid) {
    return failedResult("rejected", retryValidation.reason, meta)
  }
  return validResult(retryValidation, meta)
}
