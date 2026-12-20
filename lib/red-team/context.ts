import type {
  ChecklistItemRow,
  QaFindingRow,
} from "@/lib/supabase/database.types"

export const RED_TEAM_SOURCE_KINDS = ["checklist_item", "qa_finding"] as const
export type RedTeamSourceKind = (typeof RED_TEAM_SOURCE_KINDS)[number]

export interface RedTeamSource {
  readonly id: string
  readonly kind: RedTeamSourceKind
  readonly label: string
  readonly excerpt: string
}

export interface RedTeamContext {
  readonly sources: readonly RedTeamSource[]
  readonly advocateSourceIds: readonly string[]
  readonly challengerSourceIds: readonly string[]
}

const MAX_EXCERPT_LENGTH = 600

function excerpt(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_EXCERPT_LENGTH)
}

export function buildRedTeamContext(params: {
  readonly checklistItems: readonly ChecklistItemRow[]
  readonly qaFindings: readonly QaFindingRow[]
}): RedTeamContext {
  const sources: RedTeamSource[] = []
  const advocateSourceIds: string[] = []
  const challengerSourceIds: string[] = []

  for (const item of params.checklistItems) {
    const id = `checklist:${item.id}`
    const requirement = item.required ? "Required" : "Optional"
    const description =
      item.description === null ? "" : ` ${item.description}`
    const note =
      item.consultant_note === null
        ? ""
        : ` Consultant note: ${item.consultant_note}`
    sources.push({
      id,
      kind: "checklist_item",
      label: `Checklist — ${item.title}`,
      excerpt: excerpt(
        `Status: ${item.status}. ${requirement}. Category: ${item.category}.${description}${note}`
      ),
    })
    if (item.status === "approved" || item.status === "received") {
      advocateSourceIds.push(id)
    } else {
      challengerSourceIds.push(id)
    }
  }

  for (const finding of params.qaFindings) {
    const id = `qa:${finding.id}`
    const note =
      finding.consultant_note === null
        ? ""
        : ` Consultant note: ${finding.consultant_note}`
    sources.push({
      id,
      kind: "qa_finding",
      label: `QA — ${finding.title}`,
      excerpt: excerpt(
        `Severity: ${finding.severity}. Status: ${finding.status}. Rule: ${finding.rule_id}. ${finding.description}${note}`
      ),
    })
    if (finding.status === "resolved" || finding.status === "dismissed") {
      advocateSourceIds.push(id)
    } else if (finding.status === "open") {
      challengerSourceIds.push(id)
    }
  }

  return { sources, advocateSourceIds, challengerSourceIds }
}
