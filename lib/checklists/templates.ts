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
  {
    key: "canada-visitor-visa-starter",
    name: "Canada visitor visa — starter checklist",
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
        title: "Purpose of travel or invitation letter",
        description:
          "A client-written purpose note, invitation letter, or event details explaining the planned visit.",
        category: "application",
        required: true,
        packageAsSinglePdf: false,
      },
      {
        title: "Proof of funds and bank statements",
        description:
          "Recent financial documents showing funds available for the visit and their source.",
        category: "finance",
        required: true,
        packageAsSinglePdf: true,
      },
      {
        title: "Employment or study proof",
        description:
          "Current employment letter, business proof, or student status letter relevant to the applicant.",
        category: "application",
        required: true,
        packageAsSinglePdf: false,
      },
      {
        title: "Travel itinerary",
        description:
          "Planned travel dates and any booking or itinerary details available so far.",
        category: "application",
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
        title: "Family or sponsor information",
        description:
          "Any client-provided information about family ties or a person funding the visit.",
        category: "application",
        required: false,
        packageAsSinglePdf: false,
      },
    ],
  },
  {
    key: "uk-student-visa-starter",
    name: "UK student visa — starter checklist",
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
        title: "Confirmation of Acceptance for Studies (CAS)",
        description:
          "The current CAS or sponsor confirmation document supplied for the course.",
        category: "education",
        required: true,
        packageAsSinglePdf: false,
      },
      {
        title: "Academic certificates and transcripts",
        description:
          "Qualifications and transcripts relevant to the course and sponsor assessment.",
        category: "education",
        required: true,
        packageAsSinglePdf: true,
      },
      {
        title: "English language evidence",
        description:
          "The English language test or exemption evidence requested for this route.",
        category: "education",
        required: true,
        packageAsSinglePdf: false,
      },
      {
        title: "Financial evidence",
        description:
          "Recent financial documents showing funds held and their source.",
        category: "finance",
        required: true,
        packageAsSinglePdf: true,
      },
      {
        title: "Additional route evidence",
        description:
          "Any additional academic or route-specific evidence the consultant confirms is needed.",
        category: "application",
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
        title: "Client background or study plan",
        description:
          "Client-provided background, study plan, or supporting statement draft for consultant review.",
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
