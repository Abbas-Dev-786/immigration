import { createHash } from "node:crypto"
import { strToU8, zipSync } from "fflate"

import { buildPreparationManifest, renderPreparationManifestMarkdown } from "@/lib/preparation/manifest"
import type { Playbook } from "@/lib/playbooks/catalog"
import { buildQaReport, renderQaReportMarkdown } from "@/lib/qa/report"
import type {
  AuditEventItem,
  CaseRow,
  ChecklistItemRow,
  DocumentRow,
  DocumentVersionRow,
  IntakeAnswerRow,
  IntakeSessionRow,
  QaFindingRow,
  RedTeamReviewRow,
} from "@/lib/types"

import type { ReviewPacketDocumentPlanEntry } from "./plan"
import {
  renderAuditTrailMarkdown,
  renderIntakeBriefMarkdown,
  renderRedTeamMarkdown,
} from "./reports"

export interface ReviewPacketWarning {
  readonly path: string
  readonly filename: string
  readonly code: string
}

export interface ReviewPacketDownloadedFile extends ReviewPacketDocumentPlanEntry {
  readonly buffer: Uint8Array
}

export interface ReviewPacketManifestFile {
  readonly path: string
  readonly sourceKind: "original" | "prepared"
  readonly sourceDocumentId: string | null
  readonly versionId: string | null
  readonly versionKind: string | null
  readonly sizeBytes: number
  readonly sha256: string
}

export interface ReviewPacketManifest {
  readonly caseId: string
  readonly caseTitle: string
  readonly generatedAt: string
  readonly fileCount: number
  readonly files: readonly ReviewPacketManifestFile[]
  readonly warnings: readonly ReviewPacketWarning[]
  readonly reports: readonly string[]
}

export interface BuildReviewPacketInput {
  readonly caseRow: CaseRow
  readonly generatedAt: string
  readonly documents: readonly DocumentRow[]
  readonly versions: readonly DocumentVersionRow[]
  readonly checklistItems: readonly ChecklistItemRow[]
  readonly qaFindings: readonly QaFindingRow[]
  readonly audit: readonly AuditEventItem[]
  readonly intake: {
    readonly playbook: Playbook | null
    readonly session: IntakeSessionRow | null
    readonly answers: readonly IntakeAnswerRow[]
  }
  readonly redTeam: RedTeamReviewRow | null
  readonly downloadedFiles: readonly ReviewPacketDownloadedFile[]
  readonly warnings: readonly ReviewPacketWarning[]
}

export interface BuiltReviewPacket {
  readonly zip: Uint8Array
  readonly manifest: ReviewPacketManifest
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

function sha256(buffer: Uint8Array): string {
  return createHash("sha256").update(buffer).digest("hex")
}

function renderReadme(params: {
  readonly manifest: ReviewPacketManifest
  readonly redTeamIncluded: boolean
}): string {
  const lines: string[] = []
  lines.push(`# Review packet — ${escapeMarkdown(params.manifest.caseTitle)}`, "")
  lines.push(`Generated: ${escapeMarkdown(params.manifest.generatedAt)}`, "")
  lines.push(
    "This packet is a consultant review bundle. It is not legal advice, an eligibility decision, an approval prediction, or a legal filing. No files are submitted to a government authority by this product.",
    ""
  )
  lines.push("## Contents", "")
  lines.push("- `reports/intake-brief.md` — client answers and any validated AI brief")
  lines.push("- `reports/qa-report.md` — deterministic packet QA findings")
  lines.push(
    "- `reports/preparation-manifest.md` and `.json` — derived file inventory and SHA-256 hashes"
  )
  lines.push("- `reports/audit-trail.md` — case activity and human review events")
  if (params.redTeamIncluded) {
    lines.push("- `reports/red-team.md` — latest citation-validated Red Team review")
  }
  lines.push(
    `- \`documents/\` — ${String(params.manifest.fileCount)} included prepared or original document${params.manifest.fileCount === 1 ? "" : "s"}`
  )
  lines.push("- `manifest.json` — machine-readable inventory and download warnings", "")

  if (params.manifest.warnings.length > 0) {
    lines.push("## Warnings", "")
    for (const warning of params.manifest.warnings) {
      lines.push(
        `- ${escapeMarkdown(warning.filename)}: could not be included (${escapeMarkdown(warning.code)}).`
      )
    }
    lines.push("")
  }
  return lines.join("\n")
}

/**
 * Assembles the downloadable review packet. The caller supplies already
 * downloaded document bytes so storage I/O stays outside this pure builder.
 */
export function buildReviewPacket(
  input: BuildReviewPacketInput
): BuiltReviewPacket {
  const reportsDirectory = "reports"
  const preparationManifest = buildPreparationManifest({
    caseTitle: input.caseRow.title,
    generatedAt: input.generatedAt,
    documents: input.documents,
    versions: input.versions,
  })
  const qaReport = buildQaReport({
    caseTitle: input.caseRow.title,
    generatedAt: input.generatedAt,
    findings: input.qaFindings,
    documents: input.documents,
    checklistItems: input.checklistItems,
  })

  const reportEntries: Array<{ readonly path: string; readonly content: string }> = [
    {
      path: `${reportsDirectory}/intake-brief.md`,
      content: renderIntakeBriefMarkdown({
        caseTitle: input.caseRow.title,
        generatedAt: input.generatedAt,
        playbook: input.intake.playbook,
        session: input.intake.session,
        answers: input.intake.answers,
      }),
    },
    {
      path: `${reportsDirectory}/qa-report.md`,
      content: renderQaReportMarkdown(qaReport),
    },
    {
      path: `${reportsDirectory}/preparation-manifest.md`,
      content: renderPreparationManifestMarkdown(preparationManifest),
    },
    {
      path: `${reportsDirectory}/preparation-manifest.json`,
      content: JSON.stringify(preparationManifest, null, 2),
    },
    {
      path: `${reportsDirectory}/audit-trail.md`,
      content: renderAuditTrailMarkdown({
        caseTitle: input.caseRow.title,
        generatedAt: input.generatedAt,
        events: input.audit,
      }),
    },
  ]

  if (input.redTeam !== null) {
    reportEntries.push({
      path: `${reportsDirectory}/red-team.md`,
      content: renderRedTeamMarkdown({
        caseTitle: input.caseRow.title,
        generatedAt: input.generatedAt,
        review: input.redTeam,
      }),
    })
  }

  const manifest: ReviewPacketManifest = {
    caseId: input.caseRow.id,
    caseTitle: input.caseRow.title,
    generatedAt: input.generatedAt,
    fileCount: input.downloadedFiles.length,
    files: input.downloadedFiles.map((file) => ({
      path: file.zipPath,
      sourceKind: file.sourceKind,
      sourceDocumentId: file.sourceDocumentId,
      versionId: file.versionId,
      versionKind: file.versionKind,
      sizeBytes: file.buffer.byteLength,
      sha256: sha256(file.buffer),
    })),
    warnings: input.warnings,
    reports: reportEntries.map((entry) => entry.path),
  }

  const zipEntries: Record<string, Uint8Array> = {
    "review-packet/README.md": strToU8(
      renderReadme({
        manifest,
        redTeamIncluded: input.redTeam !== null,
      })
    ),
    "review-packet/manifest.json": strToU8(JSON.stringify(manifest, null, 2)),
  }
  for (const report of reportEntries) {
    zipEntries[`review-packet/${report.path}`] = strToU8(report.content)
  }
  for (const file of input.downloadedFiles) {
    zipEntries[`review-packet/${file.zipPath}`] = file.buffer
  }

  return {
    zip: zipSync(zipEntries, { level: 6 }),
    manifest,
  }
}
