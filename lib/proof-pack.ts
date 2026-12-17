/**
 * Pure proof-pack construction for a case.
 *
 * The pack is an audit artifact. It records the deterministic source → fact →
 * comparison chain, append-only adversarial reviews, and the human decisions
 * that remain the only authoritative outcome in the product.
 */

import {
  formatComparisonMethod,
  getAttributeGroupLabel,
  getComparisonStateLabel,
  getReviewActionLabel,
  getReviewLabelTitle,
  getReviewStatusLabel,
} from "@/lib/labels"
import type { CrossExaminationRecord } from "@/lib/data/cross-examinations"
import type {
  AuditEventItem,
  CandidateEvidenceItem,
  CandidateReviewEventItem,
  CandidateWithEvidence,
  CaseRow,
  DocumentRow,
  ProcessingRunRow,
} from "@/lib/types"

export interface ProofPackFactInput {
  readonly id: string
  readonly attribute_type: string
  readonly raw_value: string
  readonly normalized_value: string | null
  readonly source_quote: string | null
  readonly source_page: number | null
}

export interface ProofPackMentionInput {
  readonly mention: {
    readonly mention_key: string
    readonly role_in_document: string | null
    readonly display_name: string | null
  }
  readonly facts: readonly ProofPackFactInput[]
}

export interface ProofPackInput {
  readonly caseRow: CaseRow
  readonly documents: readonly DocumentRow[]
  readonly mentions: readonly ProofPackMentionInput[]
  readonly candidates: readonly CandidateWithEvidence[]
  readonly crossExaminations: readonly CrossExaminationRecord[]
  readonly audit: readonly AuditEventItem[]
  readonly runs: readonly ProcessingRunRow[]
  readonly exportedAt: string
}

export interface ProofPackResult {
  readonly case: Record<string, unknown>
  readonly documents: readonly DocumentRow[]
  readonly factLedger: readonly Record<string, unknown>[]
  readonly candidates: readonly Record<string, unknown>[]
  readonly crossExaminations: readonly CrossExaminationRecord[]
  readonly audit: readonly AuditEventItem[]
  readonly runs: readonly ProcessingRunRow[]
}

function buildCaseRecord(caseRow: CaseRow): Record<string, unknown> {
  return {
    id: caseRow.id,
    title: caseRow.title,
    description: caseRow.description,
    status: caseRow.status,
    isSynthetic: caseRow.is_synthetic,
    createdAt: caseRow.created_at,
    updatedAt: caseRow.updated_at,
  }
}

function buildFactLedger(
  mentions: readonly ProofPackMentionInput[]
): Record<string, unknown>[] {
  return mentions.flatMap((entry) =>
    entry.facts.map((fact) => ({
      id: fact.id,
      mentionKey: entry.mention.mention_key,
      roleInDocument: entry.mention.role_in_document,
      displayName: entry.mention.display_name,
      attributeType: fact.attribute_type,
      rawValue: fact.raw_value,
      normalizedValue: fact.normalized_value,
      sourceQuote: fact.source_quote,
      sourcePage: fact.source_page,
    }))
  )
}

function buildMentionRecord(
  mention: CandidateWithEvidence["mentionA"]
): Record<string, unknown> {
  return {
    id: mention.id,
    mentionKey: mention.mentionKey,
    displayName: mention.displayName,
    roleInDocument: mention.roleInDocument,
    documentId: mention.documentId,
    documentFilename: mention.documentFilename,
    facts: mention.facts,
  }
}

function buildEvidenceRecords(
  evidence: readonly CandidateEvidenceItem[]
): Record<string, unknown>[] {
  return evidence.map((item) => ({
    id: item.id,
    attributeType: item.attributeType,
    comparisonStatus: item.comparisonStatus,
    comparisonMethod: item.comparisonMethod,
    factAId: item.factAId,
    factBId: item.factBId,
    details: item.details,
  }))
}

function buildReviewRecords(
  events: readonly CandidateReviewEventItem[]
): Record<string, unknown>[] {
  return events.map((event) => ({
    id: event.id,
    action: event.action,
    note: event.note,
    actorEmail: event.actorEmail,
    previousStatus: event.previousStatus,
    newStatus: event.newStatus,
    createdAt: event.createdAt,
  }))
}

function buildCandidateRecords(
  candidates: readonly CandidateWithEvidence[],
  crossExaminationsByCandidate: ReadonlyMap<
    string,
    readonly CrossExaminationRecord[]
  >
): Record<string, unknown>[] {
  return candidates.map((candidate) => ({
    id: candidate.id,
    caseId: candidate.caseId,
    rankingScore: candidate.rankingScore,
    rankingBreakdown: candidate.rankingBreakdown,
    reviewLabel: candidate.reviewLabel,
    reviewStatus: candidate.reviewStatus,
    conflictCount: candidate.conflictCount,
    explanation: candidate.explanation,
    explanationFactIds: candidate.explanationFactIds,
    explanationStatus: candidate.explanationStatus,
    mentionA: buildMentionRecord(candidate.mentionA),
    mentionB: buildMentionRecord(candidate.mentionB),
    evidence: buildEvidenceRecords(candidate.evidence),
    reviewEvents: buildReviewRecords(candidate.reviewEvents),
    crossExaminations: crossExaminationsByCandidate.get(candidate.id) ?? [],
  }))
}

function groupCrossExaminationsByCandidate(
  crossExaminations: readonly CrossExaminationRecord[]
): Map<string, CrossExaminationRecord[]> {
  const grouped = new Map<string, CrossExaminationRecord[]>()
  for (const crossExamination of crossExaminations) {
    const existing = grouped.get(crossExamination.candidateId)
    if (existing === undefined) {
      grouped.set(crossExamination.candidateId, [crossExamination])
    } else {
      existing.push(crossExamination)
    }
  }
  return grouped
}

export function buildProofPack(input: ProofPackInput): ProofPackResult {
  return {
    case: buildCaseRecord(input.caseRow),
    documents: input.documents,
    factLedger: buildFactLedger(input.mentions),
    candidates: buildCandidateRecords(
      input.candidates,
      groupCrossExaminationsByCandidate(input.crossExaminations)
    ),
    crossExaminations: input.crossExaminations,
    audit: input.audit,
    runs: input.runs,
  }
}

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
}

function displayValue(value: unknown): string {
  return value === null || value === undefined || value === ""
    ? "—"
    : String(value)
}

/**
 * The single boundary for untrusted proof-pack text.
 *
 * Dangerous HTML characters are entity-escaped, Markdown structure characters
 * are backslash-escaped, and line breaks become literal `\\n` text so model output,
 * filenames, notes, audit fields, and metadata cannot create headings, lists,
 * links, code blocks, tables, or executable HTML.
 */
function escapeAuditText(value: unknown): string {
  return displayValue(value)
    .replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character)
    .replace(/[\\`*_{}\[\]()#+!|]/g, "\\$&")
    .replace(/[\r\n\u2028\u2029]+/g, "\\n")
}

function cell(value: unknown): string {
  return escapeAuditText(value)
}

function inline(value: unknown): string {
  return escapeAuditText(value)
}

function json(value: unknown): string {
  return escapeAuditText(JSON.stringify(value) ?? "null")
}

function factById(
  input: ProofPackInput
): ReadonlyMap<string, ProofPackFactInput> {
  return new Map(
    input.mentions.flatMap((entry) =>
      entry.facts.map((fact) => [fact.id, fact] as const)
    )
  )
}

function renderCrossExaminations(
  crossExaminations: readonly CrossExaminationRecord[],
  factLookup: ReadonlyMap<string, ProofPackFactInput>
): string[] {
  if (crossExaminations.length === 0) {
    return ["No cross-examinations were generated."]
  }

  const lines: string[] = []
  for (const record of crossExaminations) {
    lines.push(
      `- Record \`${inline(record.id)}\` — status: ${inline(record.status)}`
    )
    lines.push(`  - Generated: ${inline(record.generatedAt)}`)
    lines.push(`  - Model: \`${inline(record.modelId)}\``)
    lines.push(`  - Prompt version: \`${inline(record.promptVersion)}\``)
    lines.push(`  - Schema version: \`${inline(record.schemaVersion)}\``)
    if (record.reason !== null) {
      lines.push(`  - reason: ${inline(record.reason)}`)
    }

    if (record.status === "valid") {
      lines.push(`  - Advocate: ${inline(record.advocateSummary)}`)
      lines.push(
        `  - Advocate — Cited facts: ${renderCitations(record.advocateFactIds, factLookup)}`
      )
      lines.push(`  - Prosecutor: ${inline(record.prosecutorSummary)}`)
      lines.push(
        `  - Prosecutor — Cited facts: ${renderCitations(record.prosecutorFactIds, factLookup)}`
      )
    } else {
      lines.push("  - No AI arguments displayed.")
      lines.push("  - Deterministic comparison is authoritative.")
    }
  }
  return lines
}

function renderCitations(
  factIds: readonly string[],
  factLookup: ReadonlyMap<string, ProofPackFactInput>
): string {
  return factIds
    .map((factId) => {
      const fact = factLookup.get(factId)
      return fact === undefined
        ? inline(factId)
        : `${inline(factId)} (${inline(fact.attribute_type)}: ${inline(fact.raw_value)})`
    })
    .join(", ")
}

export function renderProofPackMarkdown(input: ProofPackInput): string {
  const factLookup = factById(input)
  const crossExaminationsByCandidate = groupCrossExaminationsByCandidate(
    input.crossExaminations
  )

  const lines: string[] = []
  lines.push("# IdentityGraph proof pack", "")
  lines.push(`Exported at: ${inline(input.exportedAt)}`, "")
  lines.push("**Audit artifact — not a legal filing.**", "")
  lines.push("- Human reviewer is the only decision-maker.")
  lines.push(
    "- Adversarial arguments are AI-generated supporting evidence, not decisions."
  )
  lines.push(
    "- Candidate links are provisional hypotheses; no records are merged automatically."
  )
  lines.push(
    `- Synthetic case data: ${input.caseRow.is_synthetic ? "Yes" : "No"}`,
    ""
  )
  lines.push("## Case metadata", "")
  lines.push("| Field | Value |", "|---|---|")
  lines.push(`| Case ID | ${cell(input.caseRow.id)} |`)
  lines.push(`| Title | ${cell(input.caseRow.title)} |`)
  lines.push(`| Status | ${cell(input.caseRow.status)} |`)
  lines.push(`| Description | ${cell(input.caseRow.description)} |`)
  lines.push(`| Created | ${cell(input.caseRow.created_at)} |`)
  lines.push(`| Updated | ${cell(input.caseRow.updated_at)} |`, "")

  lines.push("## Source documents", "")
  lines.push(
    "| File | Document ID | Type | Status | Pages | SHA-256 |",
    "|---|---|---|---|---|---|"
  )
  for (const document of input.documents) {
    lines.push(
      `| ${cell(document.filename)} | ${cell(document.id)} | ${cell(document.mime_type)} | ${cell(document.status)} | ${cell(document.page_count)} | ${cell(document.file_sha256)} |`
    )
  }
  lines.push("")

  lines.push("## Fact ledger", "")
  lines.push(
    "| Fact ID | Mention | Attribute | Raw value | Normalized value | Source quote | Page |",
    "|---|---|---|---|---|---|---|"
  )
  for (const entry of input.mentions) {
    for (const fact of entry.facts) {
      lines.push(
        `| ${cell(fact.id)} | ${cell(entry.mention.mention_key)} | ${cell(fact.attribute_type)} | ${cell(fact.raw_value)} | ${cell(fact.normalized_value)} | ${cell(fact.source_quote)} | p. ${cell(fact.source_page)} |`
      )
    }
  }
  lines.push("")

  lines.push("## Candidate comparisons", "")
  if (input.crossExaminations.length === 0) {
    lines.push("No cross-examinations were generated.", "")
  }
  if (input.candidates.length === 0) {
    lines.push("No candidate comparisons were generated.", "")
  }
  for (const candidate of input.candidates) {
    lines.push(
      `### ${inline(candidate.mentionA.documentFilename)} ↔ ${inline(candidate.mentionB.documentFilename)}`,
      ""
    )
    lines.push(`- Candidate ID: \`${inline(candidate.id)}\``)
    lines.push(
      `- Match ranking score: ${inline(candidate.rankingScore)} (priority only — not a probability)`
    )
    lines.push(
      `- Evidence label: ${inline(getReviewLabelTitle(candidate.reviewLabel))}`
    )
    lines.push(
      `- Review status: ${inline(getReviewStatusLabel(candidate.reviewStatus))}`
    )
    lines.push(`- Conflicts: ${inline(candidate.conflictCount)}`)
    lines.push(
      `- Mention A: ${inline(candidate.mentionA.displayName ?? candidate.mentionA.mentionKey)} (${inline(candidate.mentionA.mentionKey)}) — ${inline(candidate.mentionA.documentFilename)}`
    )
    lines.push(
      `- Mention B: ${inline(candidate.mentionB.displayName ?? candidate.mentionB.mentionKey)} (${inline(candidate.mentionB.mentionKey)}) — ${inline(candidate.mentionB.documentFilename)}`
    )
    lines.push("- Deterministic evidence:")
    for (const evidence of candidate.evidence) {
      lines.push(
        `  - ${inline(getAttributeGroupLabel(evidence.attributeType))}: ${inline(getComparisonStateLabel(evidence.comparisonStatus))} (${inline(formatComparisonMethod(evidence.comparisonMethod))})`
      )
      lines.push(`    - Fact A: ${inline(evidence.factAId)}`)
      lines.push(`    - Fact B: ${inline(evidence.factBId)}`)
      lines.push(`    - Details: ${json(evidence.details)}`)
    }

    lines.push("", `#### Adversarial review — ${inline(candidate.id)}`, "")
    lines.push("AI-generated adversarial review — not a decision.", "")
    lines.push(
      ...renderCrossExaminations(
        crossExaminationsByCandidate.get(candidate.id) ?? [],
        factLookup
      )
    )
    lines.push("")
  }

  lines.push("## Human review decisions", "")
  const decisions = input.candidates.flatMap((candidate) =>
    candidate.reviewEvents.map((event) => ({ candidate, event }))
  )
  if (decisions.length === 0) {
    lines.push("No human review decisions recorded.")
  } else {
    for (const { candidate, event } of decisions) {
      lines.push(
        `- ${inline(getReviewActionLabel(event.action))} by ${inline(event.actorEmail)} at ${inline(event.createdAt)} for candidate \`${inline(candidate.id)}\` — ${inline(event.previousStatus)} → ${inline(event.newStatus)}`
      )
      if (event.note !== null) {
        lines.push(`  - Note: ${inline(event.note)}`)
      }
    }
  }
  lines.push("")

  lines.push("## Audit trail", "")
  if (input.audit.length === 0) {
    lines.push("No audit events recorded.")
  } else {
    for (const event of input.audit) {
      lines.push(
        `- ${inline(event.createdAt)} — ${inline(event.eventType)}${event.actorEmail !== null ? ` (${inline(event.actorEmail)})` : ""} — source: ${inline(event.source)}`
      )
      if (event.payload !== null) {
        lines.push(`  - Payload: ${json(event.payload)}`)
      }
    }
  }
  lines.push("")

  lines.push("## Model and pipeline metadata", "")
  if (input.runs.length === 0) {
    lines.push("No processing runs recorded.")
  } else {
    for (const run of input.runs) {
      lines.push(`- Run \`${inline(run.id)}\``)
      lines.push(`  - Model: \`${inline(run.model_id)}\``)
      lines.push(`  - Mode/status: ${inline(run.mode)} / ${inline(run.status)}`)
      lines.push(`  - Prompt version: \`${inline(run.prompt_version)}\``)
      lines.push(`  - Schema version: \`${inline(run.schema_version)}\``)
      lines.push(
        `  - Normalization version: \`${inline(run.normalization_version)}\``
      )
      lines.push(`  - Ranking version: \`${inline(run.ranking_version)}\``)
      lines.push(`  - Started: ${inline(run.started_at)}`)
      lines.push(`  - Completed: ${inline(run.completed_at)}`)
      lines.push(`  - Duration (ms): ${inline(run.duration_ms)}`)
      lines.push(`  - Metadata: ${json(run.metadata)}`)
    }
  }
  lines.push("")

  return lines.join("\n")
}
