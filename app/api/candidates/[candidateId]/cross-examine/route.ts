/**
 * POST /api/candidates/[candidateId]/cross-examine — generate one immutable
 * Advocate/Prosecutor review of a candidate comparison.
 *
 * Ownership is checked through the request-scoped, RLS-enforced Supabase client.
 * The admin client is used only after that check, for deterministic evidence
 * loading and append-only persistence. The route never mutates the candidate.
 */

import type { NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse, jsonResponse } from "@/lib/api/response"
import { requireUser } from "@/lib/auth"
import { listCandidatesForCase } from "@/lib/data/candidates"
import {
  insertCrossExamination,
  type CrossExaminationRecord,
} from "@/lib/data/cross-examinations"
import { getServerEnv } from "@/lib/env/server"
import { AppError } from "@/lib/errors"
import {
  crossExamineCandidate,
  type CrossExaminationEvidenceInput,
  type CrossExaminationFactRef,
  type CrossExaminationInput,
} from "@/lib/inference/cross-examine"
import { CROSS_EXAMINATION_SCHEMA_VERSION } from "@/lib/inference/schemas"
import { createAdminClient } from "@/lib/supabase/admin"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import type {
  CandidateEvidenceItem,
  CandidateMentionSummary,
  CandidateWithEvidence,
  Json,
} from "@/lib/types"

export const runtime = "nodejs"

const CROSS_EXAMINATION_PROMPT_VERSION = "cross_examination_v1"

interface CrossExaminationResponse {
  readonly crossExamination: CrossExaminationRecord
}

function coverageFromBreakdown(breakdown: Json): number | null {
  if (
    typeof breakdown !== "object" ||
    breakdown === null ||
    Array.isArray(breakdown)
  ) {
    return null
  }
  const coverage = (breakdown as { coverage?: unknown }).coverage
  return typeof coverage === "number" ? coverage : null
}

function toFactRef(
  mention: CandidateMentionSummary,
  factId: string | null
): CrossExaminationFactRef | null {
  if (factId === null) return null
  const fact = mention.facts.find((candidate) => candidate.id === factId)
  if (fact === undefined) return null
  return {
    id: fact.id,
    attributeType: fact.attribute_type,
    rawValue: fact.raw_value,
    sourceQuote: fact.source_quote,
    sourcePage: fact.source_page,
  }
}

function toEvidenceInput(
  candidate: CandidateWithEvidence,
  item: CandidateEvidenceItem
): CrossExaminationEvidenceInput {
  return {
    attributeType: item.attributeType,
    comparisonStatus: item.comparisonStatus,
    comparisonMethod: item.comparisonMethod,
    details: item.details,
    factA: toFactRef(candidate.mentionA, item.factAId),
    factB: toFactRef(candidate.mentionB, item.factBId),
  }
}

function toCrossExaminationInput(
  candidate: CandidateWithEvidence
): CrossExaminationInput {
  return {
    candidateId: candidate.id,
    mentionA: {
      document: candidate.mentionA.documentFilename,
      role: candidate.mentionA.roleInDocument,
      displayName: candidate.mentionA.displayName,
    },
    mentionB: {
      document: candidate.mentionB.documentFilename,
      role: candidate.mentionB.roleInDocument,
      displayName: candidate.mentionB.displayName,
    },
    ranking: {
      score: candidate.rankingScore,
      label: candidate.reviewLabel,
      coverage: coverageFromBreakdown(candidate.rankingBreakdown),
      conflicts: candidate.conflictCount,
    },
    evidence: candidate.evidence.map((item) =>
      toEvidenceInput(candidate, item)
    ),
  }
}

export async function POST(
  _request: NextRequest,
  context: RouteParams<{ candidateId: string }>
): Promise<Response> {
  try {
    const { candidateId } = await context.params
    await requireUser()

    // Ownership check through RLS: a foreign candidate is invisible here.
    const supabase = await createServerSupabaseClient()
    const { data: visibleCandidate, error: candidateError } = await supabase
      .from("candidate_matches")
      .select("id, case_id")
      .eq("id", candidateId)
      .maybeSingle()

    if (candidateError) {
      throw new AppError("DB_ERROR", {
        message: "Could not load the candidate.",
        cause: candidateError,
      })
    }
    if (visibleCandidate === null) {
      throw new AppError("NOT_FOUND", {
        message: "The requested candidate was not found.",
      })
    }

    const admin = createAdminClient()
    const candidates = await listCandidatesForCase(
      admin,
      visibleCandidate.case_id
    )
    const candidate = candidates.find((entry) => entry.id === candidateId)
    if (candidate === undefined) {
      throw new AppError("NOT_FOUND", {
        message: "The requested candidate was not found.",
      })
    }

    const result = await crossExamineCandidate(
      toCrossExaminationInput(candidate)
    )
    const crossExamination = await insertCrossExamination(admin, {
      candidate_match_id: candidateId,
      status: result.status,
      advocate_summary: result.advocateSummary ?? "",
      prosecutor_summary: result.prosecutorSummary ?? "",
      advocate_fact_ids: [...result.advocateFactIds],
      prosecutor_fact_ids: [...result.prosecutorFactIds],
      reason: result.reason,
      model_id: getServerEnv().FIREWORKS_MODEL_ID,
      prompt_version: CROSS_EXAMINATION_PROMPT_VERSION,
      schema_version: CROSS_EXAMINATION_SCHEMA_VERSION,
    })

    const response: CrossExaminationResponse = { crossExamination }
    return jsonResponse(response)
  } catch (error) {
    return errorResponse(error)
  }
}
