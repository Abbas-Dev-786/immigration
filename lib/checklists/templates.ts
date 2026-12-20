/**
 * Starter checklist templates.
 *
 * These are consultant-editable starting points, not statements of current
 * legal requirements. The consultant verifies every item against the current
 * official requirements and the client's specific intake before sharing.
 */

export type ChecklistCategory =
  "identity" | "education" | "finance" | "application" | "other"

export interface ChecklistTemplateItem {
  readonly title: string
  readonly description: string
  readonly category: ChecklistCategory
  readonly required: boolean
  readonly packageAsSinglePdf: boolean
}

export interface ChecklistTemplate {
  readonly key: string
  readonly name: string
  readonly description: string
  readonly items: readonly ChecklistTemplateItem[]
}

export const DEFAULT_CHECKLIST_TEMPLATE_KEY =
  "canada-study-permit-starter" as const

export const CHECKLIST_TEMPLATES: readonly ChecklistTemplate[] = [
  {
    key: DEFAULT_CHECKLIST_TEMPLATE_KEY,
    name: "Canada study permit — starter checklist",
    description:
      "Consultant-editable starter checklist. Verify every item against the current official requirements and the client's intake before sharing.",
    items: [
      {
        title: "Passport bio page",
        description:
          "A clear copy of the applicant's passport identity page, including the passport number and expiry date.",
        category: "identity",
        required: true,
        packageAsSinglePdf: false,
      },
      {
        title: "Letter of acceptance",
        description:
          "The complete offer or acceptance letter from the designated learning institution.",
        category: "education",
        required: true,
        packageAsSinglePdf: false,
      },
      {
        title: "Academic transcripts and certificates",
        description:
          "Transcripts, mark sheets, and graduation or completion certificates relevant to the application.",
        category: "education",
        required: true,
        packageAsSinglePdf: true,
      },
      {
        title: "Language test result",
        description:
          "The applicant's official language proficiency test report, where applicable.",
        category: "education",
        required: true,
        packageAsSinglePdf: false,
      },
      {
        title: "Proof of funds and bank statements",
        description:
          "Recent financial documents showing available funds and their source.",
        category: "finance",
        required: true,
        packageAsSinglePdf: true,
      },
      {
        title: "Tuition or deposit payment receipt",
        description:
          "Receipt or confirmation for any tuition or deposit payment already made.",
        category: "finance",
        required: false,
        packageAsSinglePdf: false,
      },
      {
        title: "Passport-style photograph",
        description:
          "A recent digital photograph that meets the current specification.",
        category: "identity",
        required: true,
        packageAsSinglePdf: false,
      },
      {
        title: "Client information or statement draft",
        description:
          "Any client-provided background, study plan, or supporting statement draft for consultant review.",
        category: "application",
        required: false,
        packageAsSinglePdf: false,
      },
    ],
  },
]

export function getChecklistTemplate(
  key: string | null | undefined
): ChecklistTemplate | null {
  if (typeof key !== "string" || key.length === 0) return null
  return CHECKLIST_TEMPLATES.find((template) => template.key === key) ?? null
}
