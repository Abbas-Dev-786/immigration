import "server-only"

import { isAppError } from "@/lib/errors"
import type { IntakeSummary, IntakeSummaryResult } from "@/lib/intake/summary"
import { validateIntakeSummary } from "@/lib/intake/summary"
import type { Playbook } from "@/lib/playbooks/catalog"

import { chatJson } from "./fireworks"
import {
  buildIntakeSummaryUserContent,
  INTAKE_SUMMARY_SYSTEM_PROMPT,
} from "./prompts"
import {
  INTAKE_SUMMARY_JSON_SCHEMA,
  INTAKE_SUMMARY_SCHEMA_VERSION,
} from "./schemas"
import type { ChatMessage } from "./types"

export interface SummarizeIntakeInput {
  readonly playbook: Playbook
  readonly answers: Readonly<Record<string, string>>
}

function errorCode(error: unknown): string {
  return isAppError(error) ? error.code : "UNKNOWN"
}

function buildPayload(input: SummarizeIntakeInput) {
  const supplied = input.playbook.questions
    .map((question) => ({
      question_key: question.key,
      prompt: question.prompt,
      answer: (input.answers[question.key] ?? "").trim(),
    }))
    .filter((entry) => entry.answer.length > 0)

  return {
    playbook: {
      country: input.playbook.countryName,
      route: input.playbook.routeName,
      name: input.playbook.name,
      version: input.playbook.version,
    },
    answers: supplied,
  }
}

function correctionMessage(
  reason: string,
  allowedKeys: readonly string[]
): string {
  return [
    `Your previous answer was rejected (${reason}).`,
    "Return the JSON again. Cite only question_key values from supplied_question_keys.",
    `supplied_question_keys: ${JSON.stringify(allowedKeys)}`,
    "Do not add facts or keys that are not present in the supplied answers.",
    "Return only the JSON object.",
  ].join("\n")
}

function toValidResult(summary: IntakeSummary): IntakeSummaryResult {
  return {
    status: "valid",
    summary,
    citedQuestionKeys: summary.citedQuestionKeys,
    reason: null,
  }
}

export async function summarizeIntake(
  input: SummarizeIntakeInput
): Promise<IntakeSummaryResult> {
  const payload = buildPayload(input)
  const allowedKeys = new Set(
    payload.answers.map((entry) => entry.question_key)
  )
  const baseMessages: ChatMessage[] = [
    { role: "system", content: INTAKE_SUMMARY_SYSTEM_PROMPT },
    {
      role: "user",
      content: buildIntakeSummaryUserContent({
        ...payload,
        supplied_question_keys: [...allowedKeys],
      }),
    },
  ]

  const callModel = async (messages: readonly ChatMessage[]) =>
    chatJson({
      schemaName: INTAKE_SUMMARY_SCHEMA_VERSION,
      schema: INTAKE_SUMMARY_JSON_SCHEMA,
      messages,
      maxTokens: 2048,
    })

  let firstCall: Awaited<ReturnType<typeof callModel>>
  try {
    firstCall = await callModel(baseMessages)
  } catch (error) {
    return {
      status: "not_generated",
      summary: null,
      citedQuestionKeys: [],
      reason: errorCode(error),
    }
  }

  const firstValidation = validateIntakeSummary(firstCall.json, allowedKeys)
  if (firstValidation.valid) return toValidResult(firstValidation.summary)

  let retryCall: Awaited<ReturnType<typeof callModel>>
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
    return {
      status: "rejected",
      summary: null,
      citedQuestionKeys: [],
      reason: firstValidation.reason,
    }
  }

  const retryValidation = validateIntakeSummary(retryCall.json, allowedKeys)
  if (!retryValidation.valid) {
    return {
      status: "rejected",
      summary: null,
      citedQuestionKeys: [],
      reason: retryValidation.reason,
    }
  }
  return toValidResult(retryValidation.summary)
}
