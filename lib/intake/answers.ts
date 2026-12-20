import type {
  IntakeCanonicalKey,
  IntakeQuestion,
  Playbook,
} from "@/lib/playbooks/catalog"

export type IntakeAnswerValidation =
  | { readonly valid: true; readonly value: string }
  | { readonly valid: false; readonly reason: string }

function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (match === null) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false
  }
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export function validateIntakeAnswer(
  question: IntakeQuestion,
  raw: string
): IntakeAnswerValidation {
  const value = raw.trim()
  if (question.required && value.length === 0) {
    return { valid: false, reason: "required" }
  }
  if (value.length > question.maxLength) {
    return { valid: false, reason: "too_long" }
  }
  if (value.length === 0) {
    return { valid: true, value: "" }
  }
  if (question.type === "date") {
    return isValidIsoDate(value)
      ? { valid: true, value }
      : { valid: false, reason: "invalid_date" }
  }
  if (question.type === "single_select" || question.type === "boolean") {
    const allowed = new Set(question.options.map((option) => option.value))
    return allowed.has(value)
      ? { valid: true, value }
      : { valid: false, reason: "invalid_option" }
  }
  return { valid: true, value }
}

export function findMissingRequiredQuestions(
  playbook: Playbook,
  answers: Readonly<Record<string, string>>
): string[] {
  return playbook.questions
    .filter(
      (question) =>
        question.required && (answers[question.key] ?? "").trim().length === 0
    )
    .map((question) => question.key)
}

export interface IntakeCanonicalFact {
  readonly questionKey: string
  readonly canonicalKey: IntakeCanonicalKey
  readonly value: string
}

export function mapAnswersToIntakeFacts(
  playbook: Playbook,
  answers: Readonly<Record<string, string>>
): IntakeCanonicalFact[] {
  const facts: IntakeCanonicalFact[] = []
  for (const question of playbook.questions) {
    if (question.canonicalKey === null) continue
    const value = (answers[question.key] ?? "").trim()
    if (value.length === 0) continue
    facts.push({
      questionKey: question.key,
      canonicalKey: question.canonicalKey,
      value,
    })
  }
  return facts
}
