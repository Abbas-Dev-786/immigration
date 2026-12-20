/**
 * Versioned starter playbooks for the AI-guided client intake.
 *
 * Playbooks are consultant-editable starting points, not statements of current
 * legal requirements. The consultant verifies questions, document items, and
 * route details against current official requirements and the client's intake.
 */

export type IntakeQuestionType =
  "short_text" | "long_text" | "date" | "single_select" | "boolean"

export type IntakeCanonicalKey =
  "full_name" | "date_of_birth" | "passport_number" | "passport_expiry"

export interface IntakeQuestionOption {
  readonly value: string
  readonly label: string
}

export interface IntakeQuestion {
  readonly key: string
  readonly prompt: string
  readonly helpText: string
  readonly type: IntakeQuestionType
  readonly required: boolean
  readonly maxLength: number
  readonly options: readonly IntakeQuestionOption[]
  readonly canonicalKey: IntakeCanonicalKey | null
}

export interface Playbook {
  readonly key: string
  readonly version: string
  readonly countryCode: string
  readonly countryName: string
  readonly routeName: string
  readonly applicantProfile: string
  readonly reasonCategory: string
  readonly name: string
  readonly description: string
  readonly verificationNote: string
  readonly templateKey: string
  readonly questions: readonly IntakeQuestion[]
}

function textQuestion(
  key: string,
  prompt: string,
  helpText: string,
  options: {
    readonly type?: "short_text" | "long_text"
    readonly required?: boolean
    readonly maxLength?: number
    readonly canonicalKey?: IntakeCanonicalKey
  } = {}
): IntakeQuestion {
  return {
    key,
    prompt,
    helpText,
    type: options.type ?? "short_text",
    required: options.required ?? true,
    maxLength: options.maxLength ?? (options.type === "long_text" ? 1200 : 160),
    options: [],
    canonicalKey: options.canonicalKey ?? null,
  }
}

function dateQuestion(
  key: string,
  prompt: string,
  helpText: string,
  canonicalKey: IntakeCanonicalKey,
  required = true
): IntakeQuestion {
  return {
    key,
    prompt,
    helpText,
    type: "date",
    required,
    maxLength: 10,
    options: [],
    canonicalKey,
  }
}

const YES_NO_UNSURE: readonly IntakeQuestionOption[] = [
  { value: "no", label: "No" },
  { value: "yes", label: "Yes" },
  { value: "not_sure", label: "Not sure" },
]

const CORE_QUESTIONS: readonly IntakeQuestion[] = [
  textQuestion(
    "full_name",
    "What is your full legal name?",
    "Write your name as it appears in your passport or identity document.",
    { canonicalKey: "full_name", maxLength: 160 }
  ),
  dateQuestion(
    "date_of_birth",
    "What is your date of birth?",
    "Use the calendar date shown on your identity documents.",
    "date_of_birth"
  ),
  textQuestion(
    "passport_number",
    "What is your passport number?",
    "Enter the number exactly as shown on your passport. If you do not have a passport yet, write 'not available'.",
    { canonicalKey: "passport_number", maxLength: 60 }
  ),
  dateQuestion(
    "passport_expiry",
    "When does your passport expire?",
    "Use the expiry date shown on your passport. Leave this blank if you do not have a passport yet or do not know the date.",
    "passport_expiry",
    false
  ),
  textQuestion(
    "purpose_summary",
    "In your own words, what is the purpose of this application?",
    "Describe the plan factually. Do not worry about legal wording.",
    { type: "long_text", maxLength: 1200 }
  ),
  textQuestion(
    "education_background",
    "What is your highest education completed so far?",
    "Include the qualification, institution, and approximate completion year.",
    { type: "long_text", maxLength: 1000 }
  ),
  textQuestion(
    "employment_background",
    "What is your current employment or study situation?",
    "Include your role, employer or institution, and how long you have been there.",
    { type: "long_text", maxLength: 1000 }
  ),
  textQuestion(
    "available_funds",
    "How much money is available for this application, and in which currency?",
    "Give a factual estimate. Do not include property unless it can be readily used as evidence.",
    { maxLength: 120 }
  ),
  textQuestion(
    "funding_source",
    "Who is paying for this application, and where does the money come from?",
    "For example: savings, salary, family sponsor, scholarship, or education loan.",
    { type: "long_text", maxLength: 800 }
  ),
  {
    key: "previous_refusals",
    prompt: "Have you ever been refused a visa or denied entry to any country?",
    helpText:
      "Answer factually. Your consultant will review any explanation with you.",
    type: "boolean",
    required: true,
    maxLength: 20,
    options: YES_NO_UNSURE,
    canonicalKey: null,
  },
  textQuestion(
    "documents_available",
    "Which relevant documents do you already have?",
    "List any passport, certificates, bank statements, letters, or other documents you can upload now.",
    { type: "long_text", required: false, maxLength: 1000 }
  ),
]

export const DEFAULT_PLAYBOOK_KEY = "canada-study-permit-india" as const

export const PLAYBOOKS: readonly Playbook[] = [
  {
    key: DEFAULT_PLAYBOOK_KEY,
    version: "1.0.0",
    countryCode: "CA",
    countryName: "Canada",
    routeName: "Study permit",
    applicantProfile: "Student applicant — India starter",
    reasonCategory: "study",
    name: "Canada study permit — India starter playbook",
    description:
      "Consultant-verifiable starter playbook for collecting a student's background, study plan, funds, and document readiness.",
    verificationNote:
      "Starter only. Verify every question and checklist item against current official requirements for the client's intake before sharing.",
    templateKey: "canada-study-permit-starter",
    questions: [
      ...CORE_QUESTIONS,
      textQuestion(
        "institution_and_program",
        "Which institution and program have you been accepted to?",
        "Include the institution name, program, and intake term if known.",
        { type: "long_text", maxLength: 800 }
      ),
      textQuestion(
        "study_plan",
        "Why did you choose this program and institution?",
        "Describe your factual reasons and how the program connects to your background.",
        { type: "long_text", maxLength: 1200 }
      ),
    ],
  },
  {
    key: "canada-visitor-visa-starter",
    version: "1.0.0",
    countryCode: "CA",
    countryName: "Canada",
    routeName: "Visitor visa",
    applicantProfile: "Visitor applicant — starter",
    reasonCategory: "visit",
    name: "Canada visitor visa — starter playbook",
    description:
      "Consultant-verifiable starter playbook for collecting a visitor's purpose, travel plan, funds, and document readiness.",
    verificationNote:
      "Starter only. Verify every question and checklist item against current official requirements for the client's intake before sharing.",
    templateKey: "canada-visitor-visa-starter",
    questions: [
      ...CORE_QUESTIONS,
      textQuestion(
        "travel_dates",
        "When do you plan to travel, and for how long?",
        "Give approximate dates or the intended month and duration.",
        { maxLength: 160 }
      ),
      textQuestion(
        "host_or_invitation",
        "Who will you visit or stay with, if anyone?",
        "Include the person or organization, their relationship to you, and where they are located.",
        { type: "long_text", required: false, maxLength: 800 }
      ),
    ],
  },
  {
    key: "uk-student-visa-starter",
    version: "1.0.0",
    countryCode: "GB",
    countryName: "United Kingdom",
    routeName: "Student visa",
    applicantProfile: "Student applicant — starter",
    reasonCategory: "study",
    name: "UK student visa — starter playbook",
    description:
      "Consultant-verifiable starter playbook for collecting a student's course, sponsor, funds, and document readiness.",
    verificationNote:
      "Starter only. Verify every question and checklist item against current official requirements for the client's intake before sharing.",
    templateKey: "uk-student-visa-starter",
    questions: [
      ...CORE_QUESTIONS,
      textQuestion(
        "cas_or_institution",
        "Which institution and course will you study, and do you have a CAS?",
        "Include the institution, course, and whether a CAS has been issued.",
        { type: "long_text", maxLength: 800 }
      ),
      textQuestion(
        "study_plan",
        "Why did you choose this course and institution?",
        "Describe your factual reasons and how the course connects to your background.",
        { type: "long_text", maxLength: 1200 }
      ),
    ],
  },
]

export function getPlaybook(
  key: string | null | undefined,
  version?: string | null
): Playbook | null {
  if (typeof key !== "string" || key.length === 0) return null
  const playbook = PLAYBOOKS.find((entry) => entry.key === key)
  if (playbook === undefined) return null
  if (
    typeof version === "string" &&
    version.length > 0 &&
    playbook.version !== version
  ) {
    return null
  }
  return playbook
}

export function getIntakeQuestion(
  playbook: Playbook,
  questionKey: string
): IntakeQuestion | null {
  return (
    playbook.questions.find((question) => question.key === questionKey) ?? null
  )
}
