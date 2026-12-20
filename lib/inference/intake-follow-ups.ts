import "server-only"

import { FOLLOW_UP_PROMPT_VERSION } from "@/lib/constants"
import { isAppError } from "@/lib/errors"
import {
  validateFollowUpResult,
  type FollowUpQuestion,
  type FollowUpValidationResult,
} from "@/lib/follow-ups/validation"
import { getServerEnv } from "@/lib/env/server"
import type { Playbook } from "@/lib/playbooks/catalog"

import { chatJson } from "./fireworks"
import {
  buildIntakeFollowUpUserContent,
  INTAKE_FOLLOW_UP_SYSTEM_PROMPT,
} from "./prompts"
import {
  INTAKE_FOLLOW_UP_JSON_SCHEMA,
  INTAKE_FOLLOW_UP_SCHEMA_VERSION,
} from "./schemas"
import type { ChatJsonResult, ChatMessage, FireworksUsage } from "./types"

export interface GenerateIntakeFollowUpsInput {
  readonly playbook: Playbook
  readonly answers: Readonly<Record<string, string>>
}

export interface GenerateIntakeFollowUpsResult {
  readonly status: "valid" | "rejected" | "not_generated"
  readonly followUps: readonly FollowUpQuestion[]
  readonly citedQuestionKeys: readonly string[]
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
    promptTokens: (first?.promptTokens ?? 0) + (second?.promptTokens ?? 0),
    completionTokens:
      (first?.completionTokens ?? 0) + (second?.completionTokens ?? 0),
    totalTokens: (first?.totalTokens ?? 0) + (second?.totalTokens ?? 0),
  }
}

function correctionMessage(
  reason: string,
  allowedQuestionKeys: readonly string[]
): string {
  return [
    `Your previous follow-up set was rejected (${reason}).`,
    "Return the JSON again. Cite only question_key values from allowed_question_keys.",
    `allowed_question_keys: ${JSON.stringify(allowedQuestionKeys)}`,
    "cited_question_keys must be exactly the unique union of the question_keys used by follow_ups (empty when follow_ups is empty).",
    "Do not repeat an original question or invent facts.",
    "Return only the JSON object.",
  ].join("\n")
}

function validResult(
  validation: Extract<FollowUpValidationResult, { readonly valid: true }>,
  meta: {
    readonly modelId: string
    readonly durationMs: number
    readonly attempts: number
    readonly usage: FireworksUsage | null
  }
): GenerateIntakeFollowUpsResult {
  return {
    status: "valid",
    followUps: validation.followUps,
    citedQuestionKeys: validation.citedQuestionKeys,
    reason: null,
    modelId: meta.modelId,
    promptVersion: FOLLOW_UP_PROMPT_VERSION,
    schemaVersion: INTAKE_FOLLOW_UP_SCHEMA_VERSION,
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
): GenerateIntakeFollowUpsResult {
  return {
    status,
    followUps: [],
    citedQuestionKeys: [],
    reason,
    modelId: meta.modelId,
    promptVersion: FOLLOW_UP_PROMPT_VERSION,
    schemaVersion: INTAKE_FOLLOW_UP_SCHEMA_VERSION,
    durationMs: meta.durationMs,
    attempts: meta.attempts,
    usage: meta.usage,
  }
}

export async function generateIntakeFollowUps(
  input: GenerateIntakeFollowUpsInput
): Promise<GenerateIntakeFollowUpsResult> {
  const env = getServerEnv()
  const supplied = input.playbook.questions
    .map((question) => ({
      question_key: question.key,
      prompt: question.prompt,
      answer: (input.answers[question.key] ?? "").trim(),
    }))
    .filter((entry) => entry.answer.length > 0)

  if (supplied.length === 0) {
    return failedResult("not_generated", "no_intake_answers", {
      modelId: env.FIREWORKS_MODEL_ID,
      durationMs: 0,
      attempts: 0,
      usage: null,
    })
  }

  const allowedKeys = new Set(supplied.map((entry) => entry.question_key))
  const promptsByKey = new Map(
    supplied.map((entry) => [entry.question_key, entry.prompt] as const)
  )
  const payload = {
    playbook: {
      country: input.playbook.countryName,
      route: input.playbook.routeName,
      name: input.playbook.name,
      version: input.playbook.version,
    },
    answered_questions: supplied,
    allowed_question_keys: [...allowedKeys],
  }
  const baseMessages: ChatMessage[] = [
    { role: "system", content: INTAKE_FOLLOW_UP_SYSTEM_PROMPT },
    {
      role: "user",
      content: buildIntakeFollowUpUserContent(payload),
    },
  ]

  const callModel = async (
    messages: readonly ChatMessage[]
  ): Promise<ChatJsonResult> =>
    chatJson({
      schemaName: INTAKE_FOLLOW_UP_SCHEMA_VERSION,
      schema: INTAKE_FOLLOW_UP_JSON_SCHEMA,
      messages,
      maxTokens: 1024,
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

  const firstValidation = validateFollowUpResult(
    firstCall.json,
    allowedKeys,
    promptsByKey
  )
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
        content: correctionMessage(firstValidation.reason, [...allowedKeys]),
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

  const retryValidation = validateFollowUpResult(
    retryCall.json,
    allowedKeys,
    promptsByKey
  )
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
