import { z } from "zod"

export interface IntakeSummaryKeyFact {
  readonly label: string
  readonly value: string
  readonly questionKeys: readonly string[]
}

export interface IntakeFollowUpQuestion {
  readonly question: string
  readonly reason: string
  readonly questionKeys: readonly string[]
}

export interface IntakeSummary {
  readonly overview: string
  readonly keyFacts: readonly IntakeSummaryKeyFact[]
  readonly followUpQuestions: readonly IntakeFollowUpQuestion[]
  readonly citedQuestionKeys: readonly string[]
}

export interface IntakeSummaryResult {
  readonly status: "valid" | "rejected" | "not_generated"
  readonly summary: IntakeSummary | null
  readonly citedQuestionKeys: readonly string[]
  readonly reason: string | null
}

export type IntakeSummaryValidationResult =
  | { readonly valid: true; readonly summary: IntakeSummary }
  | { readonly valid: false; readonly reason: string }

const rawSummarySchema = z
  .object({
    overview: z.string(),
    key_facts: z.array(
      z
        .object({
          label: z.string(),
          value: z.string(),
          question_keys: z.array(z.string()),
        })
        .strict()
    ),
    follow_up_questions: z.array(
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

function normalizeKeys(keys: readonly string[]): string[] {
  return keys.map((key) => key.trim()).filter((key) => key.length > 0)
}

export function validateIntakeSummary(
  raw: unknown,
  allowedKeys: ReadonlySet<string>
): IntakeSummaryValidationResult {
  const parsed = rawSummarySchema.safeParse(raw)
  if (!parsed.success) return { valid: false, reason: "schema_invalid" }
  const data = parsed.data

  const overview = data.overview.trim()
  if (overview.length < 1 || overview.length > 700) {
    return { valid: false, reason: "overview_length" }
  }

  if (data.key_facts.length < 1 || data.key_facts.length > 8) {
    return { valid: false, reason: "key_facts_count" }
  }
  const keyFacts: IntakeSummaryKeyFact[] = []
  for (const item of data.key_facts) {
    const label = item.label.trim()
    const value = item.value.trim()
    const questionKeys = normalizeKeys(item.question_keys)
    if (label.length < 1 || label.length > 80) {
      return { valid: false, reason: "key_fact_label_length" }
    }
    if (value.length < 1 || value.length > 240) {
      return { valid: false, reason: "key_fact_value_length" }
    }
    if (questionKeys.length < 1 || questionKeys.length > 3) {
      return { valid: false, reason: "key_fact_question_keys_count" }
    }
    if (questionKeys.some((key) => !allowedKeys.has(key))) {
      return { valid: false, reason: "key_fact_unknown_question_key" }
    }
    keyFacts.push({ label, value, questionKeys })
  }

  if (data.follow_up_questions.length > 5) {
    return { valid: false, reason: "follow_up_count" }
  }
  const followUpQuestions: IntakeFollowUpQuestion[] = []
  for (const item of data.follow_up_questions) {
    const question = item.question.trim()
    const reason = item.reason.trim()
    const questionKeys = normalizeKeys(item.question_keys)
    if (question.length < 1 || question.length > 300) {
      return { valid: false, reason: "follow_up_question_length" }
    }
    if (reason.length < 1 || reason.length > 300) {
      return { valid: false, reason: "follow_up_reason_length" }
    }
    if (questionKeys.length < 1 || questionKeys.length > 3) {
      return { valid: false, reason: "follow_up_question_keys_count" }
    }
    if (questionKeys.some((key) => !allowedKeys.has(key))) {
      return { valid: false, reason: "follow_up_unknown_question_key" }
    }
    followUpQuestions.push({ question, reason, questionKeys })
  }

  const citedQuestionKeys = normalizeKeys(data.cited_question_keys)
  if (citedQuestionKeys.length < 1) {
    return { valid: false, reason: "citations_empty" }
  }
  if (new Set(citedQuestionKeys).size !== citedQuestionKeys.length) {
    return { valid: false, reason: "duplicate_citation" }
  }
  if (citedQuestionKeys.some((key) => !allowedKeys.has(key))) {
    return { valid: false, reason: "unknown_citation" }
  }

  return {
    valid: true,
    summary: {
      overview,
      keyFacts,
      followUpQuestions,
      citedQuestionKeys,
    },
  }
}

export function parseIntakeSummary(value: unknown): IntakeSummary | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null
  }
  const record = value as Record<string, unknown>
  if (
    typeof record.overview !== "string" ||
    !Array.isArray(record.keyFacts) ||
    !Array.isArray(record.followUpQuestions) ||
    !Array.isArray(record.citedQuestionKeys)
  ) {
    return null
  }
  const keyFacts: IntakeSummaryKeyFact[] = []
  for (const item of record.keyFacts) {
    if (typeof item !== "object" || item === null) return null
    const entry = item as Record<string, unknown>
    if (
      typeof entry.label !== "string" ||
      typeof entry.value !== "string" ||
      !Array.isArray(entry.questionKeys) ||
      !entry.questionKeys.every((key) => typeof key === "string")
    ) {
      return null
    }
    keyFacts.push({
      label: entry.label,
      value: entry.value,
      questionKeys: entry.questionKeys as string[],
    })
  }
  const followUpQuestions: IntakeFollowUpQuestion[] = []
  for (const item of record.followUpQuestions) {
    if (typeof item !== "object" || item === null) return null
    const entry = item as Record<string, unknown>
    if (
      typeof entry.question !== "string" ||
      typeof entry.reason !== "string" ||
      !Array.isArray(entry.questionKeys) ||
      !entry.questionKeys.every((key) => typeof key === "string")
    ) {
      return null
    }
    followUpQuestions.push({
      question: entry.question,
      reason: entry.reason,
      questionKeys: entry.questionKeys as string[],
    })
  }
  if (!record.citedQuestionKeys.every((key) => typeof key === "string")) {
    return null
  }
  return {
    overview: record.overview,
    keyFacts,
    followUpQuestions,
    citedQuestionKeys: record.citedQuestionKeys as string[],
  }
}
