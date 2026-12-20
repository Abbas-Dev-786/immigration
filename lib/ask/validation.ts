import { z } from "zod"

import { CASE_SOURCE_KINDS, type CaseCitation } from "./types"

const caseCitationSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(CASE_SOURCE_KINDS),
    label: z.string(),
    excerpt: z.string(),
  })
  .strict()

const rawAnswerSchema = z
  .object({
    status: z.enum(["answered", "insufficient_evidence"]),
    answer: z.string(),
    citation_ids: z.array(z.string()),
  })
  .strict()

export type AskAnswerValidation =
  | {
      readonly valid: true
      readonly status: "answered" | "insufficient_evidence"
      readonly answer: string
      readonly citations: readonly CaseCitation[]
    }
  | { readonly valid: false; readonly reason: string }

export function parseCaseCitations(value: unknown): CaseCitation[] {
  if (!Array.isArray(value)) return []
  const citations: CaseCitation[] = []
  for (const entry of value) {
    const parsed = caseCitationSchema.safeParse(entry)
    if (parsed.success) citations.push(parsed.data)
  }
  return citations
}

/**
 * Validates both the answer contract and citation provenance. Any unknown,
 * duplicate or unsupported citation rejects the entire model response.
 */
export function validateAskAnswer(
  raw: unknown,
  sources: readonly CaseCitation[]
): AskAnswerValidation {
  const parsed = rawAnswerSchema.safeParse(raw)
  if (!parsed.success) return { valid: false, reason: "schema_invalid" }
  const data = parsed.data
  const answer = data.answer.trim()
  const maxAnswerLength = data.status === "answered" ? 1200 : 600
  if (answer.length < 1 || answer.length > maxAnswerLength) {
    return { valid: false, reason: "answer_length" }
  }

  const citationIds = data.citation_ids.map((id) => id.trim())
  if (citationIds.some((id) => id.length === 0)) {
    return { valid: false, reason: "empty_citation" }
  }
  if (new Set(citationIds).size !== citationIds.length) {
    return { valid: false, reason: "duplicate_citation" }
  }
  if (data.status === "answered" && citationIds.length === 0) {
    return { valid: false, reason: "citations_required" }
  }
  if (citationIds.length > (data.status === "answered" ? 8 : 4)) {
    return { valid: false, reason: "too_many_citations" }
  }

  const sourceById = new Map(sources.map((source) => [source.id, source] as const))
  const citations: CaseCitation[] = []
  for (const id of citationIds) {
    const source = sourceById.get(id)
    if (source === undefined) return { valid: false, reason: "unknown_citation" }
    citations.push(source)
  }

  return {
    valid: true,
    status: data.status,
    answer,
    citations,
  }
}
