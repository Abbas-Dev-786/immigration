/**
 * Live single-document extraction smoke test (Phase 2 gate).
 *
 * Runs the real hybrid ingestion + Fireworks extraction for one file and prints
 * the validated result (no database required).
 *
 * Usage:
 *   pnpm smoke:extract fixtures/synthetic-case/files/D1-passport-extract.pdf
 *   pnpm smoke:extract fixtures/synthetic-case/files/D2-birth-certificate.pdf
 *   pnpm smoke:extract fixtures/synthetic-case/files/D7-second-passport.png
 */

import { readFile } from "node:fs/promises";
import path from "node:path";

import { isAppError } from "@/lib/errors";

try {
  process.loadEnvFile();
} catch {
  // .env may be absent; variables then come from the shell environment.
}

async function main(): Promise<void> {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error("Usage: pnpm smoke:extract <path-to-file>");
    process.exit(1);
  }

  // Dynamic imports so the env file is loaded first and the server-only stub
  // mapping from scripts/tsconfig.json applies.
  const { prepareDocumentInput } = await import("@/lib/ingestion/prepare");
  const { extractDocument } = await import("@/lib/inference/extract");

  const buffer = new Uint8Array(await readFile(filePath));
  const filename = path.basename(filePath);

  const prepared = await prepareDocumentInput({ id: "smoke-document", filename }, buffer);
  const { extraction, meta } = await extractDocument(prepared);

  console.log(
    JSON.stringify(
      {
        document: filename,
        pageCount: prepared.pageCount,
        pageKinds: prepared.pages.map((page) => page.kind),
        totalChars: prepared.totalChars,
        meta,
        extraction,
      },
      null,
      2,
    ),
  );
}

main().catch((error: unknown) => {
  if (isAppError(error)) {
    console.error(`Smoke extraction failed [${error.code}]: ${error.message}`);
    if (error.details !== undefined) {
      console.error(JSON.stringify(error.details, null, 2));
    }
  } else {
    console.error("Smoke extraction failed:", error instanceof Error ? error.message : error);
  }
  process.exit(1);
});
