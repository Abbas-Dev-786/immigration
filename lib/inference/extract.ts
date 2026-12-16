/**
 * Document extraction: prepares the chat request, calls the Fireworks adapter
 * and returns Zod-validated, post-processed identity mentions and facts.
 */

import "server-only";

import { getServerEnv } from "@/lib/env/server";
import type { PreparedDocumentInput } from "@/lib/ingestion/types";

import { chatJson } from "./fireworks";
import { buildExtractionUserContent, EXTRACTION_SYSTEM_PROMPT } from "./prompts";
import {
  EXTRACTION_JSON_SCHEMA,
  EXTRACTION_SCHEMA_VERSION,
  postValidateExtraction,
  type ValidatedExtraction,
} from "./schemas";
import type { FireworksUsage } from "./types";

export interface ExtractionMeta {
  readonly durationMs: number;
  readonly attempts: number;
  readonly usage: FireworksUsage | null;
  readonly finishReason: string | null;
  readonly providerRequestId: string | null;
}

export interface ExtractionResult {
  readonly extraction: ValidatedExtraction;
  readonly meta: ExtractionMeta;
}

export async function extractDocument(
  prepared: PreparedDocumentInput,
): Promise<ExtractionResult> {
  const env = getServerEnv();

  const result = await chatJson({
    schemaName: EXTRACTION_SCHEMA_VERSION,
    schema: EXTRACTION_JSON_SCHEMA,
    messages: [
      { role: "system", content: EXTRACTION_SYSTEM_PROMPT },
      { role: "user", content: buildExtractionUserContent(prepared) },
    ],
  });

  const extraction = postValidateExtraction(result.json, {
    documentId: prepared.documentId,
    pageCount: prepared.pageCount,
    modelId: env.FIREWORKS_MODEL_ID,
    pageKinds: prepared.pages.map((page) => page.kind),
  });

  return {
    extraction,
    meta: {
      durationMs: result.durationMs,
      attempts: result.attempts,
      usage: result.usage,
      finishReason: result.finishReason,
      providerRequestId: result.providerRequestId,
    },
  };
}
