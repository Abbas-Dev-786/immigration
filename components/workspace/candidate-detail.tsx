"use client"

/**
 * Compatibility adapter and fact-lookup helper. The workspace renders
 * CandidateInspector directly; this adapter preserves the former component
 * contract for callers and tests.
 */

import { CandidateInspector } from "@/components/workspace/candidate-inspector"
import type { AttributeFactRow, CandidateWithEvidence } from "@/lib/types"

export interface CandidateDetailProps {
  readonly candidate: CandidateWithEvidence | null
}

export function buildCandidateFactsById(
  candidate: CandidateWithEvidence | null
): ReadonlyMap<string, AttributeFactRow> {
  const factsById = new Map<string, AttributeFactRow>()

  if (candidate !== null) {
    for (const fact of [
      ...candidate.mentionA.facts,
      ...candidate.mentionB.facts,
    ]) {
      factsById.set(fact.id, fact)
    }
  }

  return factsById
}

export function CandidateDetail({ candidate }: CandidateDetailProps) {
  return (
    <CandidateInspector
      candidate={candidate}
      factsById={buildCandidateFactsById(candidate)}
    />
  )
}
