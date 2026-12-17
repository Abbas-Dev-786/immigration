/**
 * IdentityGraph evaluation against the human-authored answer key (Phase 5 gate).
 *
 * Usage: pnpm eval
 *
 * Runs the real pipeline in-process (no HTTP, no database): for each of the
 * eight synthetic fixture documents → hybrid ingestion → Fireworks extraction
 * (pinned model) → deterministic reconciliation (ranking_v1) → metrics versus
 * `fixtures/answer-key.json`. Writes `plans/evidence/eval-report.json` and
 * prints a readable summary. Exits non-zero if a hard target fails.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { DEMO_FIXTURE_FILES } from "@/lib/constants";
import type { ValidatedExtraction } from "@/lib/inference/schemas";

import type { AnswerKey } from "./lib/eval-metrics";

try {
  process.loadEnvFile();
} catch {
  // .env may be absent; variables then come from the shell environment.
}

interface PerDocumentResult {
  readonly id: string;
  readonly file: string;
  readonly durationMs: number;
  readonly attempts: number;
  readonly status: "completed" | "failed";
  readonly error: string | null;
}

function pct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

async function main(): Promise<void> {
  const root = process.cwd();
  const answerKey = JSON.parse(
    await readFile(path.join(root, "fixtures", "answer-key.json"), "utf8"),
  ) as AnswerKey;

  const { prepareDocumentInput } = await import("@/lib/ingestion/prepare");
  const { extractDocument } = await import("@/lib/inference/extract");
  const { buildCandidateDrafts } = await import("@/lib/reconciliation/candidates");
  const {
    EXTRACTION_SCHEMA_VERSION,
    NORMALIZATION_VERSION,
    PROMPT_VERSION,
    RANKING_VERSION,
  } = await import("@/lib/constants");
  const { getServerEnv } = await import("@/lib/env/server");
  const {
    buildComparisonMentionsFromExtractions,
    computeExtractionMetrics,
    computeReconciliationMetrics,
  } = await import("./lib/eval-metrics");

  const env = getServerEnv();
  const evalStartedAt = Date.now();
  const extractions = new Map<string, ValidatedExtraction>();
  const perDocument: PerDocumentResult[] = [];

  console.log(`IdentityGraph evaluation — model ${env.FIREWORKS_MODEL_ID}\n`);

  for (const fixture of DEMO_FIXTURE_FILES) {
    const documentStartedAt = Date.now();
    try {
      const filePath = path.join(root, "fixtures", "synthetic-case", "files", fixture.filename);
      const buffer = new Uint8Array(await readFile(filePath));
      const prepared = await prepareDocumentInput(
        { id: fixture.id, filename: fixture.filename },
        buffer,
      );
      const { extraction, meta } = await extractDocument(prepared);
      extractions.set(fixture.id, extraction);
      perDocument.push({
        id: fixture.id,
        file: fixture.filename,
        durationMs: Date.now() - documentStartedAt,
        attempts: meta.attempts,
        status: "completed",
        error: null,
      });
      console.log(
        `✓ ${fixture.id} ${fixture.filename} — ${String(meta.durationMs)} ms, ${String(meta.attempts)} attempt(s), ${String(meta.usage?.totalTokens ?? "?")} tokens`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      perDocument.push({
        id: fixture.id,
        file: fixture.filename,
        durationMs: Date.now() - documentStartedAt,
        attempts: 0,
        status: "failed",
        error: message,
      });
      console.error(`✗ ${fixture.id} ${fixture.filename} — ${message}`);
    }
  }

  const comparisonMentions = buildComparisonMentionsFromExtractions(extractions);
  const drafts = buildCandidateDrafts(comparisonMentions);
  const extractionMetrics = computeExtractionMetrics(extractions, answerKey);
  const reconciliationMetrics = computeReconciliationMetrics(drafts, answerKey);
  const durationMs = Date.now() - evalStartedAt;

  const failures: string[] = [];
  if (perDocument.some((document) => document.status !== "completed")) {
    failures.push("extraction_failures");
  }
  if (extractionMetrics.provenanceValidRate < 1) failures.push("provenance_incomplete");
  if (extractionMetrics.unexpectedFactCount > 0) failures.push("unexpected_facts");
  if (reconciliationMetrics.lookalikeFalsePositiveRate.falsePositives > 0) {
    failures.push("lookalike_false_positive");
  }
  if (reconciliationMetrics.conflictDetection.matched < reconciliationMetrics.conflictDetection.total) {
    failures.push("conflict_detection_miss");
  }
  if (reconciliationMetrics.labelAccuracy.matched < 25) {
    failures.push("label_accuracy_below_25_of_28");
  }
  if (!reconciliationMetrics.unresolvedHandling.passed) failures.push("unresolved_handling");

  const report = {
    generatedAt: new Date().toISOString(),
    durationMs,
    meta: {
      modelId: env.FIREWORKS_MODEL_ID,
      promptVersion: PROMPT_VERSION,
      schemaVersion: EXTRACTION_SCHEMA_VERSION,
      normalizationVersion: NORMALIZATION_VERSION,
      rankingVersion: RANKING_VERSION,
      documents: DEMO_FIXTURE_FILES.length,
      perDocument,
    },
    extraction: extractionMetrics,
    reconciliation: reconciliationMetrics,
    targets: { passed: failures.length === 0, failures },
  };

  const reportPath = path.join(root, "plans", "evidence", "eval-report.json");
  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  console.log("\nExtraction (expected vs extracted):");
  console.log("type         expected  extracted  matched  precision  recall   f1");
  for (const [type, metric] of Object.entries(extractionMetrics.byType)) {
    console.log(
      `${type.padEnd(12)} ${String(metric.expected).padStart(8)}  ${String(metric.extracted).padStart(9)}  ${String(metric.matched).padStart(7)}  ${pct(metric.precision).padStart(9)}  ${pct(metric.recall).padStart(6)}  ${metric.f1.toFixed(3)}`,
    );
  }
  console.log(
    `provenance valid rate: ${pct(extractionMetrics.provenanceValidRate)} · unexpected facts: ${String(extractionMetrics.unexpectedFactCount)}`,
  );

  console.log("\nReconciliation:");
  console.log(
    `  state accuracy:            ${String(reconciliationMetrics.stateAccuracy.matched)}/${String(reconciliationMetrics.stateAccuracy.total)} (${pct(reconciliationMetrics.stateAccuracy.rate)})`,
  );
  console.log(
    `  label accuracy:            ${String(reconciliationMetrics.labelAccuracy.matched)}/${String(reconciliationMetrics.labelAccuracy.total)} (${pct(reconciliationMetrics.labelAccuracy.rate)})`,
  );
  console.log(
    `  same-person recall:        ${String(reconciliationMetrics.samePersonRecall.matched)}/${String(reconciliationMetrics.samePersonRecall.total)} (${pct(reconciliationMetrics.samePersonRecall.rate)}) misses: ${reconciliationMetrics.samePersonRecall.misses.join(", ") || "none"}`,
  );
  console.log(
    `  lookalike false positives: ${String(reconciliationMetrics.lookalikeFalsePositiveRate.falsePositives)}/${String(reconciliationMetrics.lookalikeFalsePositiveRate.total)}`,
  );
  console.log(
    `  conflict detection:        ${String(reconciliationMetrics.conflictDetection.matched)}/${String(reconciliationMetrics.conflictDetection.total)}`,
  );
  console.log(
    `  unresolved handling:       conflict-bearing flagged ${String(reconciliationMetrics.unresolvedHandling.conflictBearingFlagged)}/${String(reconciliationMetrics.unresolvedHandling.conflictBearingTotal)}, auto-accepted ${String(reconciliationMetrics.unresolvedHandling.autoAccepted)}`,
  );

  console.log(`\nReport written to ${path.relative(root, reportPath)} (${String(durationMs)} ms)`);

  if (failures.length > 0) {
    console.error(`EVAL_TARGETS=FAIL (${failures.join(", ")})`);
    process.exit(1);
  }
  console.log("EVAL_TARGETS=PASS");
}

main().catch((error: unknown) => {
  console.error("Evaluation failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
