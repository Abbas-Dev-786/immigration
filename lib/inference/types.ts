/**
 * Provider-agnostic chat types used by the Fireworks adapter.
 */

export type ChatContentPart =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "image_url"; readonly image_url: { readonly url: string } };

export interface ChatMessage {
  readonly role: "system" | "user" | "assistant";
  readonly content: string | readonly ChatContentPart[];
}

export interface JsonSchemaResponseFormat {
  readonly type: "json_schema";
  readonly json_schema: {
    readonly name: string;
    readonly schema: Record<string, unknown>;
  };
}

export interface FireworksUsage {
  readonly promptTokens: number | null;
  readonly completionTokens: number | null;
  readonly totalTokens: number | null;
}

export interface ChatJsonRequest {
  /** Name registered in `response_format.json_schema.name` (also the schema version). */
  readonly schemaName: string;
  /** JSON Schema (subset supported by Fireworks structured outputs). */
  readonly schema: Record<string, unknown>;
  readonly messages: readonly ChatMessage[];
  readonly maxTokens?: number;
}

export interface ChatJsonResult {
  /** Parsed JSON value (not yet schema-validated — callers validate with Zod). */
  readonly json: unknown;
  /** Raw assistant message content (JSON text). Never log this — it may contain document text. */
  readonly rawContent: string;
  readonly finishReason: string | null;
  readonly usage: FireworksUsage | null;
  readonly providerRequestId: string | null;
  readonly durationMs: number;
  readonly attempts: number;
}
