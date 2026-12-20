import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"

import { evaluateQaFindings } from "@/lib/qa/eval"
import { buildQaFindings, type QaRuleInput } from "@/lib/qa/rules"

interface QaFixture extends Omit<QaRuleInput, "now"> {
  readonly now: string
  readonly expected: readonly {
    readonly ruleId: string
    readonly documentId: string | null
  }[]
}

async function main(): Promise<void> {
  const root = process.cwd()
  const raw = await readFile(
    path.join(root, "fixtures", "qa-answer-key.json"),
    "utf8"
  )
  const fixture = JSON.parse(raw) as QaFixture
  const findings = buildQaFindings({
    now: new Date(fixture.now),
    staleFinancialDays: fixture.staleFinancialDays,
    checklistItems: fixture.checklistItems,
    documents: fixture.documents,
    facts: fixture.facts,
  })
  const evaluation = evaluateQaFindings(
    findings.map((finding) => ({
      ruleId: finding.ruleId,
      documentId: finding.documentId,
    })),
    fixture.expected
  )
  const report = {
    generatedAt: new Date().toISOString(),
    ruleVersion: findings[0]?.ruleVersion ?? "qa_rules_v1",
    ...evaluation,
    actualKeys: findings.map((finding) => ({
      ruleId: finding.ruleId,
      documentId: finding.documentId,
      fingerprint: finding.fingerprint,
    })),
  }
  await writeFile(
    path.join(root, "plans", "evidence", "qa-eval-report.json"),
    `${JSON.stringify(report, null, 2)}\n`,
    "utf8"
  )
  console.log(
    `QA eval: precision=${String(evaluation.precision)} recall=${String(evaluation.recall)} f1=${String(evaluation.f1)} (${String(evaluation.truePositives)}/${String(evaluation.expected)} expected, ${String(evaluation.falsePositives)} false positives)`
  )
}

await main()
