import { z } from "zod"

export interface RedTeamArgument {
  readonly summary: string
  readonly citationIds: readonly string[]
}

export type RedTeamArgumentValidation =
  | { readonly valid: true; readonly argument: RedTeamArgument }
  | { readonly valid: false; readonly reason: string }

const rawArgumentSchema = z
  .object({
    summary: z.string(),
    citation_ids: z.array(z.string()),
  })
  .strict()

export function validateRedTeamArgument(
  raw: unknown,
  allowedSourceIds: readonly string[]
): RedTeamArgumentValidation {
  const parsed = rawArgumentSchema.safeParse(raw)
  if (!parsed.success) return { valid: false, reason: "schema_invalid" }
  const summary = parsed.data.summary.trim()
  if (summary.length < 1 || summary.length > 600) {
    return { valid: false, reason: "summary_length" }
  }
  const citationIds = parsed.data.citation_ids.map((id) => id.trim())
  if (citationIds.some((id) => id.length === 0)) {
    return { valid: false, reason: "empty_citation" }
  }
  if (new Set(citationIds).size !== citationIds.length) {
    return { valid: false, reason: "duplicate_citation" }
  }
  if (citationIds.length > 8) {
    return { valid: false, reason: "too_many_citations" }
  }
  const allowed = new Set(allowedSourceIds)
  if (citationIds.some((id) => !allowed.has(id))) {
    return { valid: false, reason: "unknown_citation" }
  }
  if (allowedSourceIds.length > 0 && citationIds.length === 0) {
    return { valid: false, reason: "citations_required" }
  }
  return { valid: true, argument: { summary, citationIds } }
}
