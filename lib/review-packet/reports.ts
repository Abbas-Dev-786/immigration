import { parseIntakeSummary } from "@/lib/intake/summary"
import type { Playbook } from "@/lib/playbooks/catalog"
import type {
  AuditEventItem,
  IntakeAnswerRow,
  IntakeSessionRow,
  RedTeamReviewRow,
} from "@/lib/types"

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

function renderList(values: readonly string[]): string {
  return values.length === 0 ? "—" : values.map(escapeMarkdown).join(", ")
}

export function renderIntakeBriefMarkdown(params: {
  readonly caseTitle: string
  readonly generatedAt: string
  readonly playbook: Playbook | null
  readonly session: IntakeSessionRow | null
  readonly answers: readonly IntakeAnswerRow[]
}): string {
  const lines: string[] = []
  lines.push("# Client intake brief", "")
  lines.push(`Case: ${escapeMarkdown(params.caseTitle)}`, "")
  lines.push(`Generated: ${escapeMarkdown(params.generatedAt)}`, "")
  lines.push(
    "This brief is a consultant review aid. It is not legal advice, an eligibility decision, or an approval prediction.",
    ""
  )

  if (params.playbook !== null) {
    lines.push(
      `Playbook: ${escapeMarkdown(params.playbook.name)} (v${escapeMarkdown(params.playbook.version)})`,
      ""
    )
    lines.push(
      `Route: ${escapeMarkdown(params.playbook.countryName)} — ${escapeMarkdown(params.playbook.routeName)}`,
      ""
    )
  } else {
    lines.push("Playbook: No starter playbook is linked to this case.", "")
  }

  if (params.session === null) {
    lines.push("No client intake session has been created for this case.", "")
    return lines.join("\n")
  }

  lines.push("## Session", "")
  lines.push(`- Status: ${escapeMarkdown(params.session.status)}`)
  lines.push(`- Created: ${escapeMarkdown(params.session.created_at)}`)
  lines.push(`- Expires: ${escapeMarkdown(params.session.expires_at)}`)
  lines.push(
    `- Completed: ${params.session.completed_at === null ? "—" : escapeMarkdown(params.session.completed_at)}`
  )
  lines.push(
    `- AI summary status: ${escapeMarkdown(params.session.summary_status)}`,
    ""
  )

  const summary =
    params.session.summary_status === "valid"
      ? parseIntakeSummary(params.session.summary)
      : null
  lines.push("## AI-generated case brief", "")
  if (summary === null) {
    lines.push(
      params.session.summary_reason === null
        ? "No valid AI brief is stored for this session."
        : `No valid AI brief is stored (reason: ${escapeMarkdown(params.session.summary_reason)}).`,
      ""
    )
  } else {
    lines.push(escapeMarkdown(summary.overview), "")
    lines.push("### Key facts", "")
    for (const fact of summary.keyFacts) {
      lines.push(
        `- **${escapeMarkdown(fact.label)}:** ${escapeMarkdown(fact.value)} (sources: ${renderList(fact.questionKeys)})`
      )
    }
    lines.push("")
    lines.push("### Follow-up questions", "")
    if (summary.followUpQuestions.length === 0) {
      lines.push("No follow-up questions were generated.", "")
    } else {
      for (const followUp of summary.followUpQuestions) {
        lines.push(
          `- ${escapeMarkdown(followUp.question)} — ${escapeMarkdown(followUp.reason)} (sources: ${renderList(followUp.questionKeys)})`
        )
      }
      lines.push("")
    }
    lines.push(
      `Cited answer keys: ${renderList(summary.citedQuestionKeys)}`,
      ""
    )
  }

  lines.push("## Client answers", "")
  if (params.answers.length === 0) {
    lines.push("No client answers have been saved yet.", "")
  } else {
    const questionByKey = new Map(
      (params.playbook?.questions ?? []).map((question) => [question.key, question] as const)
    )
    const answerByKey = new Map(
      params.answers.map((answer) => [answer.question_key, answer] as const)
    )
    const orderedKeys = [
      ...(params.playbook?.questions.map((question) => question.key) ?? []),
      ...params.answers
        .map((answer) => answer.question_key)
        .filter((key) => !questionByKey.has(key)),
    ]
    for (const key of [...new Set(orderedKeys)]) {
      const answer = answerByKey.get(key)
      if (answer === undefined) continue
      const prompt = questionByKey.get(key)?.prompt ?? key.replace(/_/g, " ")
      lines.push(`### ${escapeMarkdown(prompt)}`, "")
      lines.push(escapeMarkdown(answer.answer_text), "")
    }
  }

  return lines.join("\n")
}

export function renderAuditTrailMarkdown(params: {
  readonly caseTitle: string
  readonly generatedAt: string
  readonly events: readonly AuditEventItem[]
}): string {
  const lines: string[] = []
  lines.push("# Case audit trail", "")
  lines.push(`Case: ${escapeMarkdown(params.caseTitle)}`, "")
  lines.push(`Generated: ${escapeMarkdown(params.generatedAt)}`, "")
  lines.push(`Events: ${String(params.events.length)}`, "")
  lines.push(
    "This timeline records case activity and human review decisions. It is an audit aid, not a legal filing.",
    ""
  )
  if (params.events.length === 0) {
    lines.push("No audit events are recorded for this case.", "")
    return lines.join("\n")
  }
  for (const event of params.events) {
    const actor =
      event.actorEmail === null ? "system or anonymous" : event.actorEmail
    lines.push(
      `- ${escapeMarkdown(event.createdAt)} — **${escapeMarkdown(event.eventType)}** — ${escapeMarkdown(actor)}`
    )
    if (event.payload !== null) {
      lines.push(
        `  - Payload: ${escapeMarkdown(JSON.stringify(event.payload))}`
      )
    }
  }
  lines.push("")
  return lines.join("\n")
}

export function renderRedTeamMarkdown(params: {
  readonly caseTitle: string
  readonly generatedAt: string
  readonly review: RedTeamReviewRow
}): string {
  const lines: string[] = []
  lines.push("# Pre-submission Red Team review", "")
  lines.push(`Case: ${escapeMarkdown(params.caseTitle)}`, "")
  lines.push(`Generated: ${escapeMarkdown(params.generatedAt)}`, "")
  lines.push(`Status: ${escapeMarkdown(params.review.status)}`, "")
  lines.push(
    "AI-generated review support only. The consultant remains the decision-maker. This is not legal advice, an eligibility decision, or an approval prediction.",
    ""
  )
  lines.push(`- Model: ${escapeMarkdown(params.review.model_id)}`)
  lines.push(`- Prompt version: ${escapeMarkdown(params.review.prompt_version)}`)
  lines.push(`- Schema version: ${escapeMarkdown(params.review.schema_version)}`)
  if (params.review.reason !== null) {
    lines.push(`- Reason: ${escapeMarkdown(params.review.reason)}`)
  }
  lines.push("")

  if (params.review.status !== "valid") {
    lines.push(
      "No AI review arguments are displayed because the generated output did not pass validation. Deterministic checklist and QA findings remain authoritative.",
      ""
    )
    return lines.join("\n")
  }

  lines.push("## Advocate — documented packet support", "")
  lines.push(escapeMarkdown(params.review.advocate_summary), "")
  lines.push(
    `Citations: ${renderList(params.review.advocate_citation_ids)}`,
    ""
  )
  lines.push("## Challenger — items to verify", "")
  lines.push(escapeMarkdown(params.review.challenger_summary), "")
  lines.push(
    `Citations: ${renderList(params.review.challenger_citation_ids)}`,
    ""
  )
  return lines.join("\n")
}
