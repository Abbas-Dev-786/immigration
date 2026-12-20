import type {
  Json,
  QaFindingRow,
  QaSeverity,
} from "@/lib/supabase/database.types"

export interface QaReportSummary {
  readonly total: number
  readonly open: number
  readonly resolved: number
  readonly dismissed: number
  readonly critical: number
  readonly warning: number
  readonly info: number
}

export interface QaReportFinding {
  readonly id: string
  readonly ruleId: string
  readonly ruleVersion: string
  readonly severity: QaSeverity
  readonly status: QaFindingRow["status"]
  readonly title: string
  readonly description: string
  readonly sourceDocumentId: string | null
  readonly sourceFilename: string | null
  readonly checklistItemId: string | null
  readonly checklistItemTitle: string | null
  readonly evidence: Json
  readonly consultantNote: string | null
  readonly resolvedAt: string | null
  readonly createdAt: string
}

export interface QaReport {
  readonly caseTitle: string
  readonly generatedAt: string
  readonly summary: QaReportSummary
  readonly findings: readonly QaReportFinding[]
}

export function buildQaReport(params: {
  readonly caseTitle: string
  readonly generatedAt: string
  readonly findings: readonly QaFindingRow[]
  readonly documents: readonly {
    readonly id: string
    readonly filename: string
  }[]
  readonly checklistItems: readonly {
    readonly id: string
    readonly title: string
  }[]
}): QaReport {
  const documentById = new Map(
    params.documents.map((document) => [document.id, document] as const)
  )
  const itemById = new Map(
    params.checklistItems.map((item) => [item.id, item] as const)
  )
  const findings = params.findings.map((finding) => ({
    id: finding.id,
    ruleId: finding.rule_id,
    ruleVersion: finding.rule_version,
    severity: finding.severity,
    status: finding.status,
    title: finding.title,
    description: finding.description,
    sourceDocumentId: finding.document_id,
    sourceFilename:
      finding.document_id === null
        ? null
        : (documentById.get(finding.document_id)?.filename ?? null),
    checklistItemId: finding.checklist_item_id,
    checklistItemTitle:
      finding.checklist_item_id === null
        ? null
        : (itemById.get(finding.checklist_item_id)?.title ?? null),
    evidence: finding.evidence,
    consultantNote: finding.consultant_note,
    resolvedAt: finding.resolved_at,
    createdAt: finding.created_at,
  }))

  const countSeverity = (severity: QaSeverity) =>
    findings.filter((finding) => finding.severity === severity).length

  return {
    caseTitle: params.caseTitle,
    generatedAt: params.generatedAt,
    summary: {
      total: findings.length,
      open: findings.filter((finding) => finding.status === "open").length,
      resolved: findings.filter((finding) => finding.status === "resolved")
        .length,
      dismissed: findings.filter((finding) => finding.status === "dismissed")
        .length,
      critical: countSeverity("critical"),
      warning: countSeverity("warning"),
      info: countSeverity("info"),
    },
    findings,
  }
}

function escapeMarkdown(value: unknown): string {
  return String(value ?? "—")
    .replace(/[&<>"']/g, (character) => {
      switch (character) {
        case "&":
          return "&amp;"
        case "<":
          return "&lt;"
        case ">":
          return "&gt;"
        case '"':
          return "&quot;"
        default:
          return "&apos;"
      }
    })
    .replace(/[\\`*_{}\[\]()#+!|]/g, "\\$&")
    .replace(/[\r\n\u2028\u2029]+/g, "\\n")
}

export function renderQaReportMarkdown(report: QaReport): string {
  const lines: string[] = []
  lines.push("# Packet QA report", "")
  lines.push(`Case: ${escapeMarkdown(report.caseTitle)}`, "")
  lines.push(`Generated: ${escapeMarkdown(report.generatedAt)}`, "")
  lines.push(
    "This is a consultant review aid generated from extracted document evidence. It is not legal advice, an eligibility decision, or an approval prediction.",
    ""
  )
  lines.push("## Summary", "")
  lines.push(`- Total findings: ${String(report.summary.total)}`)
  lines.push(`- Open: ${String(report.summary.open)}`)
  lines.push(`- Resolved: ${String(report.summary.resolved)}`)
  lines.push(`- Dismissed: ${String(report.summary.dismissed)}`)
  lines.push(`- Critical: ${String(report.summary.critical)}`)
  lines.push(`- Warning: ${String(report.summary.warning)}`)
  lines.push(`- Info: ${String(report.summary.info)}`, "")
  lines.push("## Findings", "")

  if (report.findings.length === 0) {
    lines.push("No QA findings were generated.", "")
  } else {
    for (const finding of report.findings) {
      lines.push(`### ${escapeMarkdown(finding.title)}`, "")
      lines.push(`- Severity: ${escapeMarkdown(finding.severity)}`)
      lines.push(`- Status: ${escapeMarkdown(finding.status)}`)
      lines.push(
        `- Rule: ${escapeMarkdown(finding.ruleId)} (${escapeMarkdown(finding.ruleVersion)})`
      )
      if (finding.sourceFilename !== null) {
        lines.push(
          `- Source document: ${escapeMarkdown(finding.sourceFilename)}`
        )
      }
      if (finding.checklistItemTitle !== null) {
        lines.push(
          `- Checklist item: ${escapeMarkdown(finding.checklistItemTitle)}`
        )
      }
      lines.push("", escapeMarkdown(finding.description), "")
      if (finding.evidence !== null && typeof finding.evidence === "object") {
        lines.push(
          `- Evidence: ${escapeMarkdown(JSON.stringify(finding.evidence))}`
        )
      }
      if (finding.consultantNote !== null) {
        lines.push(
          `- Consultant note: ${escapeMarkdown(finding.consultantNote)}`
        )
      }
      lines.push("")
    }
  }

  lines.push(
    "---",
    "",
    "No files are submitted to a government authority by this product.",
    ""
  )
  return lines.join("\n")
}
