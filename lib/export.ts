/**
 * Markdown export of a case (pure; used by `GET /api/cases/[caseId]/export?format=md`).
 */

import {
  formatComparisonMethod,
  getAttributeGroupLabel,
  getComparisonStateLabel,
  getReviewActionLabel,
  getReviewLabelTitle,
  getReviewStatusLabel,
} from "@/lib/labels";
import type { AuditEventItem, CandidateWithEvidence, CaseRow, DocumentRow } from "@/lib/types";

export interface ExportMentionInput {
  readonly mention: {
    readonly mention_key: string;
    readonly role_in_document: string | null;
    readonly display_name: string | null;
  };
  readonly facts: readonly {
    readonly attribute_type: string;
    readonly raw_value: string;
    readonly normalized_value: string | null;
    readonly source_quote: string | null;
    readonly source_page: number | null;
  }[];
}

export interface CaseExportInput {
  readonly caseRow: CaseRow;
  readonly documents: readonly DocumentRow[];
  readonly mentions: readonly ExportMentionInput[];
  readonly candidates: readonly CandidateWithEvidence[];
  readonly audit: readonly AuditEventItem[];
  readonly exportedAt: string;
}

export function renderCaseMarkdown(input: CaseExportInput): string {
  const lines: string[] = [];

  lines.push(`# IdentityGraph export — ${input.caseRow.title}`, "");
  lines.push(`Exported at ${input.exportedAt}. Synthetic data only.`, "");
  lines.push(
    "> Candidate links are provisional hypotheses for human review — they are not verified identities and no records are merged automatically.",
    "",
  );

  lines.push("## Case");
  lines.push(`- Status: ${input.caseRow.status}`);
  lines.push(`- Documents: ${input.documents.length}`);
  lines.push(`- Candidates: ${input.candidates.length}`);
  lines.push(`- Created: ${input.caseRow.created_at}`);
  if (input.caseRow.description !== null) lines.push(`- Description: ${input.caseRow.description}`);
  lines.push("");

  lines.push("## Documents", "| File | Type | Status | Pages |", "|---|---|---|---|");
  for (const document of input.documents) {
    lines.push(
      `| ${document.filename} | ${document.mime_type} | ${document.status} | ${document.page_count ?? "—"} |`,
    );
  }
  lines.push("");

  lines.push("## Extracted mentions");
  for (const row of input.mentions) {
    lines.push(
      `### ${row.mention.display_name ?? row.mention.mention_key} (${row.mention.mention_key}) — ${row.mention.role_in_document ?? "role not stated"}`,
    );
    for (const fact of row.facts) {
      const normalized =
        fact.normalized_value !== null ? ` (normalized: ${fact.normalized_value})` : "";
      const quote =
        fact.source_quote !== null
          ? ` — “${fact.source_quote}” (p. ${fact.source_page ?? "?"})`
          : "";
      lines.push(`- ${fact.attribute_type}: ${fact.raw_value}${normalized}${quote}`);
    }
    lines.push("");
  }

  lines.push("## Candidate links");
  for (const candidate of input.candidates) {
    lines.push(`### ${candidate.mentionA.documentFilename} ↔ ${candidate.mentionB.documentFilename}`);
    lines.push(`- Match ranking score: ${candidate.rankingScore} (priority only — not a probability)`);
    lines.push(`- Evidence label: ${getReviewLabelTitle(candidate.reviewLabel)}`);
    lines.push(`- Review status: ${getReviewStatusLabel(candidate.reviewStatus)}`);
    lines.push(`- Conflicts: ${candidate.conflictCount}`);
    for (const evidence of candidate.evidence) {
      lines.push(
        `  - ${getAttributeGroupLabel(evidence.attributeType)}: ${getComparisonStateLabel(evidence.comparisonStatus)} (${formatComparisonMethod(evidence.comparisonMethod)})`,
      );
    }
    if (candidate.explanation !== null) {
      lines.push("- AI-generated summary:");
      lines.push(`  ${candidate.explanation.replace(/\n/g, "\n  ")}`);
    }
    for (const event of candidate.reviewEvents) {
      lines.push(
        `- Review: ${getReviewActionLabel(event.action)} by ${event.actorEmail ?? "reviewer"} at ${event.createdAt}${event.note !== null ? ` — ${event.note}` : ""}`,
      );
    }
    lines.push("");
  }

  lines.push("## Audit trail");
  for (const event of input.audit) {
    lines.push(
      `- ${event.createdAt} — ${event.eventType}${event.actorEmail !== null ? ` (${event.actorEmail})` : ""}`,
    );
  }
  lines.push("");

  return lines.join("\n");
}
