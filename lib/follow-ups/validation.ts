import { z } from "zod"

export interface FollowUpQuestion {
  readonly question: string
  readonly reason: string
  readonly questionKeys: readonly string[]
}

export type FollowUpValidationResult =
  | {
      readonly valid: true
      readonly followUps: readonly FollowUpQuestion[]
      readonly citedQuestionKeys: readonly string[]
    }
  | { readonly valid: false; readonly reason: string }

const rawFollowUpSchema = z
  .object({
    follow_ups: z.array(
      z
        .object({
          question: z.string(),
          reason: z.string(),
          question_keys: z.array(z.string()),
        })
        .strict()
    ),
    cited_question_keys: z.array(z.string()),
  })
  .strict()

const storedQuestionSchema = z
  .object({
    question: z.string(),
    reason: z.string(),
    questionKeys: z.array(z.string()),
  })
  .strict()

function normalizeKeys(keys: readonly string[]): string[] {
  return keys.map((key) => key.trim()).filter((key) => key.length > 0)
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ")
}

export function validateFollowUpResult(
  raw: unknown,
  allowedQuestionKeys: ReadonlySet<string>,
  originalPromptsByKey: ReadonlyMap<string, string> = new Map()
): FollowUpValidationResult {
  const parsed = rawFollowUpSchema.safeParse(raw)
  if (!parsed.success) return { valid: false, reason: "schema_invalid" }
  const data = parsed.data
  if (data.follow_ups.length > 3) {
    return { valid: false, reason: "follow_up_count" }
  }

  const followUps: FollowUpQuestion[] = []
  const usedKeys = new Set<string>()
  const seenQuestions = new Set<string>()
  for (const item of data.follow_ups) {
    const question = item.question.trim()
    const reason = item.reason.trim()
    const questionKeys = normalizeKeys(item.question_keys)
    if (question.length < 1 || question.length > 300) {
      return { valid: false, reason: "follow_up_question_length" }
    }
    if (reason.length < 1 || reason.length > 300) {
      return { valid: false, reason: "follow_up_reason_length" }
    }
    if (questionKeys.length < 1 || questionKeys.length > 2) {
      return { valid: false, reason: "follow_up_question_keys_count" }
    }
    if (new Set(questionKeys).size !== questionKeys.length) {
      return { valid: false, reason: "duplicate_question_key" }
    }
    if (questionKeys.some((key) => !allowedQuestionKeys.has(key))) {
      return { valid: false, reason: "unknown_question_key" }
    }
    const normalizedQuestion = normalizeText(question)
    if (seenQuestions.has(normalizedQuestion)) {
      return { valid: false, reason: "duplicate_follow_up" }
    }
    seenQuestions.add(normalizedQuestion)
    for (const key of questionKeys) {
      usedKeys.add(key)
      const original = originalPromptsByKey.get(key)
      if (
        original !== undefined &&
        normalizeText(original) === normalizedQuestion
      ) {
        return { valid: false, reason: "question_repeats_original" }
      }
    }
    followUps.push({ question, reason, questionKeys })
  }

  const citedQuestionKeys = normalizeKeys(data.cited_question_keys)
  if (new Set(citedQuestionKeys).size !== citedQuestionKeys.length) {
    return { valid: false, reason: "duplicate_citation" }
  }
  if (citedQuestionKeys.some((key) => !allowedQuestionKeys.has(key))) {
    return { valid: false, reason: "unknown_citation" }
  }
  if (
    citedQuestionKeys.length !== usedKeys.size ||
    citedQuestionKeys.some((key) => !usedKeys.has(key))
  ) {
    return { valid: false, reason: "citation_set_mismatch" }
  }

  return { valid: true, followUps, citedQuestionKeys }
}

export function parseFollowUpQuestions(value: unknown): FollowUpQuestion[] {
  if (!Array.isArray(value)) return []
  const followUps: FollowUpQuestion[] = []
  for (const entry of value) {
    const parsed = storedQuestionSchema.safeParse(entry)
    if (parsed.success) followUps.push(parsed.data)
  }
  return followUps
}
