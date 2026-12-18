/**
 * Two-agent adversarial cross-examination.
 *
 * The Advocate and Prosecutor receive only the deterministic candidate evidence
 * groups assigned to their role. Their
 * outputs are validated together by the deterministic grounding validator.
 * Neither agent decides anything: the human reviewer remains the judge.
 */

import "server-only"

import { isAppError } from "@/lib/errors"
import {
  validateCrossExamination,
  type CrossExaminationGrounding,
} from "@/lib/reconciliation/cross-examination-grounding"
import type { ComparisonStatus, Json } from "@/lib/supabase/database.types"

import { chatJson } from "./fireworks"
import {
  ADVOCATE_CROSS_EXAMINATION_SYSTEM_PROMPT,
  buildCrossExaminationUserContent,
  PROSECUTOR_CROSS_EXAMINATION_SYSTEM_PROMPT,
} from "./prompts"
import {
  CROSS_EXAMINATION_JSON_SCHEMA,
  CROSS_EXAMINATION_SCHEMA_VERSION,
} from "./schemas"
import type { ChatMessage, ChatJsonResult } from "./types"

export interface CrossExaminationFactRef {
  readonly id: string
  readonly attributeType: string
  readonly rawValue: string
  readonly sourceQuote: string | null
  readonly sourcePage: number | null
}

export interface CrossExaminationEvidenceInput {
  readonly attributeType: string
  readonly comparisonStatus: ComparisonStatus
  readonly comparisonMethod: string
  readonly details: Json
  readonly factA: CrossExaminationFactRef | null
  readonly factB: CrossExaminationFactRef | null
}

export interface CrossExaminationInput {
  readonly candidateId: string
  readonly mentionA: {
    readonly document: string
    readonly role: string | null
    readonly displayName: string | null
  }
  readonly mentionB: {
    readonly document: string
    readonly role: string | null
    readonly displayName: string | null
  }
  readonly ranking: {
    readonly score: number
    readonly label: string | null
    readonly coverage: number | null
    readonly conflicts: number
  }
  readonly evidence: readonly CrossExaminationEvidenceInput[]
}

export interface CrossExaminationResult {
  readonly status: "valid" | "rejected" | "not_generated"
  readonly advocateSummary: string | null
  readonly prosecutorSummary: string | null
  readonly advocateFactIds: readonly string[]
  readonly prosecutorFactIds: readonly string[]
  readonly reason: string | null
}

type CrossExaminationRole = "advocate" | "prosecutor"

const ADVOCATE_STATUSES: ReadonlySet<ComparisonStatus> = new Set([
  "agree",
  "possible_equivalent",
])
const PROSECUTOR_STATUSES: ReadonlySet<ComparisonStatus> = new Set([
  "conflict",
  "missing",
  "not_comparable",
])

function evidenceForRole(
  evidence: readonly CrossExaminationEvidenceInput[],
  role: CrossExaminationRole
): readonly CrossExaminationEvidenceInput[] {
  const statuses = role === "advocate" ? ADVOCATE_STATUSES : PROSECUTOR_STATUSES
  return evidence.filter((item) => statuses.has(item.comparisonStatus))
}

function collectFactIds(
  evidence: readonly CrossExaminationEvidenceInput[]
): Set<string> {
  const factIds = new Set<string>()
  for (const item of evidence) {
    for (const fact of [item.factA, item.factB]) {
      if (fact !== null) factIds.add(fact.id)
    }
  }
  return factIds
}

function buildGrounding(
  advocateEvidence: readonly CrossExaminationEvidenceInput[],
  prosecutorEvidence: readonly CrossExaminationEvidenceInput[]
): CrossExaminationGrounding {
  return {
    advocateFactIds: collectFactIds(advocateEvidence),
    prosecutorFactIds: collectFactIds(prosecutorEvidence),
  }
}

function buildPayload(
  input: CrossExaminationInput,
  evidence: readonly CrossExaminationEvidenceInput[],
  role: CrossExaminationRole,
  allowedFactIds: readonly string[]
): Record<string, unknown> {
  return {
    role,
    candidate_id: input.candidateId,
    mention_a: {
      document: input.mentionA.document,
      role: input.mentionA.role,
      display_name: input.mentionA.displayName,
    },
    mention_b: {
      document: input.mentionB.document,
      role: input.mentionB.role,
      display_name: input.mentionB.displayName,
    },
    ranking: {
      match_ranking_score: input.ranking.score,
      evidence_label: input.ranking.label,
      coverage: input.ranking.coverage,
      conflict_count: input.ranking.conflicts,
    },
    groups: evidence.map((item) => ({
      attribute_type: item.attributeType,
      state: item.comparisonStatus,
      method: item.comparisonMethod,
      details: item.details,
      fact_a: item.factA,
      fact_b: item.factB,
    })),
    allowed_fact_ids: [...allowedFactIds],
  }
}

function buildMessages(
  input: CrossExaminationInput,
  role: CrossExaminationRole,
  evidence: readonly CrossExaminationEvidenceInput[],
  allowedFactIds: readonly string[]
): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        role === "advocate"
          ? ADVOCATE_CROSS_EXAMINATION_SYSTEM_PROMPT
          : PROSECUTOR_CROSS_EXAMINATION_SYSTEM_PROMPT,
    },
    {
      role: "user",
      content: buildCrossExaminationUserContent(
        buildPayload(input, evidence, role, [...allowedFactIds]),
        [...allowedFactIds]
      ),
    },
  ]
}

function toErrorMessage(error: unknown): string {
  return isAppError(error) ? error.code : "UNKNOWN"
}

function notGenerated(reason: string): CrossExaminationResult {
  return {
    status: "not_generated",
    advocateSummary: null,
    prosecutorSummary: null,
    advocateFactIds: [],
    prosecutorFactIds: [],
    reason,
  }
}

export async function crossExamineCandidate(
  input: CrossExaminationInput
): Promise<CrossExaminationResult> {
  const advocateEvidence = evidenceForRole(input.evidence, "advocate")
  const prosecutorEvidence = evidenceForRole(input.evidence, "prosecutor")

  if (advocateEvidence.length === 0) {
    return notGenerated("advocate_no_admissible_facts")
  }
  if (prosecutorEvidence.length === 0) {
    return notGenerated("prosecutor_no_admissible_facts")
  }

  const grounding = buildGrounding(advocateEvidence, prosecutorEvidence)

  const callRole = async (
    role: CrossExaminationRole,
    evidence: readonly CrossExaminationEvidenceInput[]
  ): Promise<ChatJsonResult> => {
    const allowedFactIds =
      role === "advocate"
        ? grounding.advocateFactIds
        : grounding.prosecutorFactIds
    return chatJson({
      schemaName: CROSS_EXAMINATION_SCHEMA_VERSION,
      schema: CROSS_EXAMINATION_JSON_SCHEMA,
      messages: buildMessages(input, role, evidence, [...allowedFactIds]),
      maxTokens: 512,
    })
  }

  const [advocateCall, prosecutorCall] = await Promise.allSettled([
    callRole("advocate", advocateEvidence),
    callRole("prosecutor", prosecutorEvidence),
  ])

  if (
    advocateCall.status === "rejected" ||
    prosecutorCall.status === "rejected"
  ) {
    const failures: string[] = []
    if (advocateCall.status === "rejected") {
      failures.push(
        `advocate_model_error:${toErrorMessage(advocateCall.reason)}`
      )
    }
    if (prosecutorCall.status === "rejected") {
      failures.push(
        `prosecutor_model_error:${toErrorMessage(prosecutorCall.reason)}`
      )
    }

    console.error(
      "[cross-examination] model call failed",
      JSON.stringify({
        candidateId: input.candidateId,
        reason: failures.join(";"),
      })
    )
    return notGenerated(failures.join(";"))
  }

  const advocate = advocateCall.value.json as {
    summary?: unknown
    fact_ids?: unknown
  }
  const prosecutor = prosecutorCall.value.json as {
    summary?: unknown
    fact_ids?: unknown
  }
  const validation = validateCrossExamination(
    {
      advocate_summary: advocate.summary,
      prosecutor_summary: prosecutor.summary,
      advocate_fact_ids: advocate.fact_ids,
      prosecutor_fact_ids: prosecutor.fact_ids,
    },
    grounding
  )

  if (!validation.valid) {
    console.error(
      "[cross-examination] grounding rejected",
      JSON.stringify({
        candidateId: input.candidateId,
        reason: validation.reason,
      })
    )
    return {
      status: "rejected",
      advocateSummary: null,
      prosecutorSummary: null,
      advocateFactIds: [],
      prosecutorFactIds: [],
      reason: validation.reason,
    }
  }

  return {
    status: "valid",
    advocateSummary: validation.crossExamination.advocateSummary,
    prosecutorSummary: validation.crossExamination.prosecutorSummary,
    advocateFactIds: validation.crossExamination.advocateFactIds,
    prosecutorFactIds: validation.crossExamination.prosecutorFactIds,
    reason: null,
  }
}
