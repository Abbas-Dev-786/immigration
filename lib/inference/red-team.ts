import "server-only"

import { RED_TEAM_PROMPT_VERSION } from "@/lib/constants"
import { isAppError } from "@/lib/errors"
import type { RedTeamSource } from "@/lib/red-team/context"
import { validateRedTeamArgument } from "@/lib/red-team/validation"
import { getServerEnv } from "@/lib/env/server"

import { chatJson } from "./fireworks"
import {
  buildRedTeamUserContent,
  RED_TEAM_ADVOCATE_SYSTEM_PROMPT,
  RED_TEAM_CHALLENGER_SYSTEM_PROMPT,
} from "./prompts"
import {
  RED_TEAM_ARGUMENT_JSON_SCHEMA,
  RED_TEAM_ARGUMENT_SCHEMA_VERSION,
} from "./schemas"
import type { ChatJsonResult, ChatMessage, FireworksUsage } from "./types"

export type RedTeamRole = "advocate" | "challenger"

export interface RunRedTeamInput {
  readonly sources: readonly RedTeamSource[]
  readonly advocateSourceIds: readonly string[]
  readonly challengerSourceIds: readonly string[]
}

export interface RedTeamServiceResult {
  readonly status: "valid" | "rejected" | "not_generated"
  readonly advocateSummary: string
  readonly challengerSummary: string
  readonly advocateCitationIds: readonly string[]
  readonly challengerCitationIds: readonly string[]
  readonly reason: string | null
  readonly modelId: string
  readonly promptVersion: string
  readonly schemaVersion: string
  readonly durationMs: number | null
  readonly attempts: number | null
  readonly usage: FireworksUsage | null
}

type RoleOutcome =
  | {
      readonly ok: true
      readonly summary: string
      readonly citationIds: readonly string[]
      readonly attempts: number
      readonly durationMs: number
      readonly usage: FireworksUsage | null
    }
  | {
      readonly ok: false
      readonly kind: "rejected" | "not_generated"
      readonly reason: string
      readonly attempts: number
      readonly durationMs: number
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

function emptyRoleSummary(role: RedTeamRole): string {
  return role === "advocate"
    ? "No approved or received checklist items or closed QA findings are available in the supplied packet sources."
    : "No missing or needs-review checklist items or open QA findings are available in the supplied packet sources."
}

function correctionMessage(
  role: RedTeamRole,
  reason: string,
  allowedSourceIds: readonly string[]
): string {
  return [
    `Your previous ${role} argument was rejected (${reason}).`,
    "Return the JSON again. Cite only source IDs from allowed_source_ids.",
    `allowed_source_ids: ${JSON.stringify(allowedSourceIds)}`,
    "Do not invent facts, IDs, legal conclusions, or outcome predictions.",
    "Return only the JSON object.",
  ].join("\n")
}

async function runRole(
  input: RunRedTeamInput,
  role: RedTeamRole,
  allowedSourceIds: readonly string[]
): Promise<RoleOutcome> {
  if (allowedSourceIds.length === 0) {
    return {
      ok: true,
      summary: emptyRoleSummary(role),
      citationIds: [],
      attempts: 0,
      durationMs: 0,
      usage: null,
    }
  }

  const allowed = new Set(allowedSourceIds)
  const payload = {
    role,
    sources: input.sources
      .filter((source) => allowed.has(source.id))
      .map((source) => ({
        id: source.id,
        kind: source.kind,
        label: source.label,
        excerpt: source.excerpt,
      })),
    allowed_source_ids: [...allowedSourceIds],
  }
  const baseMessages: ChatMessage[] = [
    {
      role: "system",
      content:
        role === "advocate"
          ? RED_TEAM_ADVOCATE_SYSTEM_PROMPT
          : RED_TEAM_CHALLENGER_SYSTEM_PROMPT,
    },
    {
      role: "user",
      content: buildRedTeamUserContent(payload, allowedSourceIds),
    },
  ]

  const callModel = async (
    messages: readonly ChatMessage[]
  ): Promise<ChatJsonResult> =>
    chatJson({
      schemaName: RED_TEAM_ARGUMENT_SCHEMA_VERSION,
      schema: RED_TEAM_ARGUMENT_JSON_SCHEMA,
      messages,
      maxTokens: 768,
    })

  let firstCall: ChatJsonResult
  try {
    firstCall = await callModel(baseMessages)
  } catch (error) {
    return {
      ok: false,
      kind: "not_generated",
      reason: errorCode(error),
      attempts: 0,
      durationMs: 0,
      usage: null,
    }
  }

  let currentCall = firstCall
  let validation = validateRedTeamArgument(currentCall.json, allowedSourceIds)
  let attempts = currentCall.attempts
  let durationMs = currentCall.durationMs
  let usage = currentCall.usage

  // Citation failures are correctable. Allow two corrective retries before
  // rejecting the snapshot so a single bad UUID does not discard a usable run.
  const MAX_CORRECTIVE_RETRIES = 2
  for (
    let retry = 0;
    retry < MAX_CORRECTIVE_RETRIES && !validation.valid;
    retry += 1
  ) {
    let nextCall: ChatJsonResult
    try {
      nextCall = await callModel([
        ...baseMessages,
        { role: "assistant", content: currentCall.rawContent },
        {
          role: "user",
          content: correctionMessage(role, validation.reason, allowedSourceIds),
        },
      ])
    } catch {
      return {
        ok: false,
        kind: "rejected",
        reason: validation.reason,
        attempts,
        durationMs,
        usage,
      }
    }
    attempts += nextCall.attempts
    durationMs += nextCall.durationMs
    usage = addUsage(usage, nextCall.usage)
    currentCall = nextCall
    validation = validateRedTeamArgument(currentCall.json, allowedSourceIds)
  }

  if (!validation.valid) {
    return {
      ok: false,
      kind: "rejected",
      reason: validation.reason,
      attempts,
      durationMs,
      usage,
    }
  }
  return {
    ok: true,
    summary: validation.argument.summary,
    citationIds: validation.argument.citationIds,
    attempts,
    durationMs,
    usage,
  }
}

export async function runRedTeamReview(
  input: RunRedTeamInput
): Promise<RedTeamServiceResult> {
  const env = getServerEnv()
  const [advocate, challenger] = await Promise.all([
    runRole(input, "advocate", input.advocateSourceIds),
    runRole(input, "challenger", input.challengerSourceIds),
  ])

  const attempts = advocate.attempts + challenger.attempts
  const durationMs = advocate.durationMs + challenger.durationMs
  const usage = addUsage(advocate.usage, challenger.usage)
  const base = {
    modelId: env.FIREWORKS_MODEL_ID,
    promptVersion: RED_TEAM_PROMPT_VERSION,
    schemaVersion: RED_TEAM_ARGUMENT_SCHEMA_VERSION,
    attempts,
    durationMs,
    usage,
  }

  if (!advocate.ok || !challenger.ok) {
    const failures: string[] = []
    if (!advocate.ok) {
      failures.push(`advocate_${advocate.kind}:${advocate.reason}`)
    }
    if (!challenger.ok) {
      failures.push(`challenger_${challenger.kind}:${challenger.reason}`)
    }
    const hasGenerationFailure =
      (!advocate.ok && advocate.kind === "not_generated") ||
      (!challenger.ok && challenger.kind === "not_generated")
    return {
      ...base,
      status: hasGenerationFailure ? "not_generated" : "rejected",
      advocateSummary: "",
      challengerSummary: "",
      advocateCitationIds: [],
      challengerCitationIds: [],
      reason: failures.join("; "),
    }
  }

  return {
    ...base,
    status: "valid",
    advocateSummary: advocate.summary,
    challengerSummary: challenger.summary,
    advocateCitationIds: advocate.citationIds,
    challengerCitationIds: challenger.citationIds,
    reason: null,
  }
}
