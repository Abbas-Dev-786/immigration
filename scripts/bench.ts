/**
 * Sequential vs concurrent extraction benchmark (TDD §7.6 / Phase 5 gate).
 *
 * Usage: pnpm bench
 *
 * Same fixture, same pinned model, same prompt: runs extraction sequentially
 * (one worker) and concurrently (MAX_CONCURRENT_DOCUMENTS workers), measuring
 * wall-clock and per-document durations. Writes `plans/evidence/bench-report.json`.
 * Numbers are observed, not predicted — provider queueing, rate limits and
 * network latency affect the result.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { DEMO_FIXTURE_FILES } from "@/lib/constants";

try {
  process.loadEnvFile();
} catch {
  // .env may be absent; variables then come from the shell environment.
}

interface BenchDocumentResult {
  readonly file: string;
  readonly durationMs: number;
  readonly attempts: number;
  readonly totalTokens: number | null;
  readonly status: "completed" | "failed";
}

interface BenchModeResult {
  readonly wallMs: number;
  readonly perDocument: readonly BenchDocumentResult[];
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

async function main(): Promise<void> {
  const root = process.cwd();
  const { prepareDocumentInput } = await import("@/lib/ingestion/prepare");
  const { extractDocument } = await import("@/lib/inference/extract");
  const { mapWithConcurrency } = await import("@/lib/pipeline/concurrency");
  const { PROMPT_VERSION } = await import("@/lib/constants");
  const { getServerEnv } = await import("@/lib/env/server");
  const env = getServerEnv();

  const fixturePath = (filename: string): string =>
    path.join(root, "fixtures", "synthetic-case", "files", filename);

  // Warm-up (not timed): one extraction of the smallest fixture.
  try {
    const warmupBuffer = new Uint8Array(await readFile(fixturePath("D4-travel-record.txt")));
    const prepared = await prepareDocumentInput(
      { id: "warmup", filename: "D4-travel-record.txt" },
      warmupBuffer,
    );
    await extractDocument(prepared);
    console.log("warm-up complete\n");
  } catch (error) {
    console.warn("warm-up failed (continuing):", error instanceof Error ? error.message : error);
  }

  async function runMode(mode: "sequential" | "concurrent"): Promise<BenchModeResult> {
    const limit = mode === "sequential" ? 1 : env.MAX_CONCURRENT_DOCUMENTS;
    const wallStartedAt = Date.now();

    const settled = await mapWithConcurrency(
      DEMO_FIXTURE_FILES,
      limit,
      async (fixture): Promise<BenchDocumentResult> => {
        const documentStartedAt = Date.now();
        try {
          const buffer = new Uint8Array(await readFile(fixturePath(fixture.filename)));
          const prepared = await prepareDocumentInput(
            { id: fixture.id, filename: fixture.filename },
            buffer,
          );
          const { meta } = await extractDocument(prepared);
          return {
            file: fixture.filename,
            durationMs: Date.now() - documentStartedAt,
            attempts: meta.attempts,
            totalTokens: meta.usage?.totalTokens ?? null,
            status: "completed",
          };
        } catch (error) {
          console.error(
            `  ${mode} ✗ ${fixture.filename}: ${error instanceof Error ? error.message : String(error)}`,
          );
          return {
            file: fixture.filename,
            durationMs: Date.now() - documentStartedAt,
            attempts: 0,
            totalTokens: null,
            status: "failed",
          };
        }
      },
    );

    const wallMs = Date.now() - wallStartedAt;
    const perDocument: BenchDocumentResult[] = settled.map((entry) =>
      entry.ok
        ? entry.value
        : {
            file: entry.item.filename,
            durationMs: 0,
            attempts: 0,
            totalTokens: null,
            status: "failed" as const,
          },
    );

    console.log(`${mode}: ${String(wallMs)} ms`);
    for (const document of perDocument) {
      console.log(
        `  ${document.file.padEnd(32)} ${String(document.durationMs).padStart(6)} ms · attempts ${String(document.attempts)} · tokens ${document.totalTokens === null ? "?" : String(document.totalTokens)}`,
      );
    }
    return { wallMs, perDocument };
  }

  console.log("Running sequential extraction (limit 1)…");
  const sequential = await runMode("sequential");

  console.log(`\nRunning concurrent extraction (limit ${String(env.MAX_CONCURRENT_DOCUMENTS)})…`);
  const concurrent = await runMode("concurrent");

  const observedSpeedup =
    concurrent.wallMs > 0 ? round2(sequential.wallMs / concurrent.wallMs) : null;
  const failed = [...sequential.perDocument, ...concurrent.perDocument].some(
    (document) => document.status === "failed",
  );

  const report = {
    generatedAt: new Date().toISOString(),
    modelId: env.FIREWORKS_MODEL_ID,
    promptVersion: PROMPT_VERSION,
    documents: DEMO_FIXTURE_FILES.length,
    concurrency: env.MAX_CONCURRENT_DOCUMENTS,
    sequential,
    concurrent,
    observedSpeedup,
    notes:
      "Provider queueing, rate limits and network latency affect results; numbers are observed, not predicted.",
  };

  const reportPath = path.join(root, "plans", "evidence", "bench-report.json");
  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  console.log(`\nSequential wall time: ${String(sequential.wallMs)} ms`);
  console.log(
    `Concurrent wall time: ${String(concurrent.wallMs)} ms (limit ${String(env.MAX_CONCURRENT_DOCUMENTS)})`,
  );
  console.log(
    `Observed speedup: ${observedSpeedup === null ? "n/a" : `${observedSpeedup.toFixed(2)}×`}`,
  );
  console.log(`Report written to ${path.relative(root, reportPath)}`);

  if (failed) {
    console.error("BENCH=FAIL (one or more extraction calls failed)");
    process.exit(1);
  }
  console.log("BENCH=PASS");
}

main().catch((error: unknown) => {
  console.error("Benchmark failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
