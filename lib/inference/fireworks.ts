/**
 * Fireworks Nexus adapter (server-only).
 *
 * Talks to the OpenAI-compatible Chat Completions endpoint with:
 *   - a pinned model ID (`FIREWORKS_MODEL_ID`, never `auto`),
 *   - `response_format: json_schema` structured output,
 *   - per-attempt timeouts and bounded retries with exponential backoff + jitter.
 *
 * Retryable: HTTP 429/5xx, network errors, timeouts, truncated output
 * (`finish_reason === "length"`, retried once with a larger token budget) and a
 * single malformed-JSON retry. Everything else fails fast with a typed AppError.
 */

import "server-only";

import { getServerEnv } from "@/lib/env/server";
import { AppError } from "@/lib/errors";

import type { ChatJsonRequest, ChatJsonResult, FireworksUsage } from "./types";

const DEFAULT_MAX_TOKENS = 4096;
const TRUNCATION_RETRY_MAX_TOKENS = 8192;
const BASE_BACKOFF_MS = 500;
const JITTER_MS = 250;
const MAX_RETRY_AFTER_MS = 10_000;

export function isRetryableHttpStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

/** Exponential backoff (500 ms, 1000 ms, …) plus 0–249 ms jitter. */
export function computeBackoffMs(attempt: number, random: () => number = Math.random): number {
  const exponential = BASE_BACKOFF_MS * 2 ** Math.max(0, attempt - 1);
  return exponential + Math.floor(random() * JITTER_MS);
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (headerValue === null) return null;
  const seconds = Number(headerValue);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

interface FireworksUsagePayload {
  readonly prompt_tokens?: unknown;
  readonly completion_tokens?: unknown;
  readonly total_tokens?: unknown;
}

interface FireworksChoicePayload {
  readonly message?: { readonly content?: unknown };
  readonly finish_reason?: unknown;
}

interface FireworksResponsePayload {
  readonly choices?: readonly FireworksChoicePayload[];
  readonly usage?: FireworksUsagePayload;
  readonly id?: unknown;
}

function toNullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function extractUsage(payload: FireworksResponsePayload): FireworksUsage | null {
  if (payload.usage === undefined) return null;
  return {
    promptTokens: toNullableNumber(payload.usage.prompt_tokens),
    completionTokens: toNullableNumber(payload.usage.completion_tokens),
    totalTokens: toNullableNumber(payload.usage.total_tokens),
  };
}

type AttemptOutcome =
  | {
      readonly kind: "success";
      readonly result: Omit<ChatJsonResult, "attempts" | "durationMs">;
    }
  | {
      readonly kind: "retry";
      readonly error: AppError;
      readonly retryAfterMs: number | null;
      readonly increaseTokens: boolean;
    }
  | { readonly kind: "fail"; readonly error: AppError };

export async function chatJson(request: ChatJsonRequest): Promise<ChatJsonResult> {
  const env = getServerEnv();
  const endpoint = `${env.FIREWORKS_BASE_URL.replace(/\/+$/, "")}/chat/completions`;
  const maxAttempts = 1 + env.MODEL_MAX_RETRIES;
  const startedAt = Date.now();

  let maxTokens = request.maxTokens ?? DEFAULT_MAX_TOKENS;
  let parseRetryUsed = false;
  let tokensIncreased = false;

  const runAttempt = async (): Promise<AttemptOutcome> => {
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.FIREWORKS_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: env.FIREWORKS_MODEL_ID,
          messages: request.messages,
          temperature: 0,
          max_tokens: maxTokens,
          response_format: {
            type: "json_schema",
            json_schema: { name: request.schemaName, schema: request.schema },
          },
        }),
        signal: AbortSignal.timeout(env.MODEL_REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      const isTimeout =
        error instanceof DOMException &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      return {
        kind: "retry",
        error: new AppError(isTimeout ? "MODEL_TIMEOUT" : "MODEL_SERVER_ERROR", { cause: error }),
        retryAfterMs: null,
        increaseTokens: false,
      };
    }

    if (!response.ok) {
      const status = response.status;
      if (status === 429) {
        return {
          kind: "retry",
          error: new AppError("MODEL_RATE_LIMITED", { details: { status } }),
          retryAfterMs: parseRetryAfterMs(response.headers.get("retry-after")),
          increaseTokens: false,
        };
      }
      if (isRetryableHttpStatus(status)) {
        return {
          kind: "retry",
          error: new AppError("MODEL_SERVER_ERROR", { details: { status } }),
          retryAfterMs: parseRetryAfterMs(response.headers.get("retry-after")),
          increaseTokens: false,
        };
      }
      return {
        kind: "fail",
        error: new AppError("MODEL_SERVER_ERROR", {
          message: `The model provider rejected the request (HTTP ${status}).`,
          details: { status },
        }),
      };
    }

    let payload: FireworksResponsePayload;
    try {
      payload = (await response.json()) as FireworksResponsePayload;
    } catch (error) {
      return {
        kind: "retry",
        error: new AppError("MODEL_INVALID_JSON", { cause: error }),
        retryAfterMs: null,
        increaseTokens: false,
      };
    }

    const choice = payload.choices?.[0];
    const content = choice?.message?.content;
    const finishReason = typeof choice?.finish_reason === "string" ? choice.finish_reason : null;

    if (finishReason === "length") {
      if (!tokensIncreased) {
        return {
          kind: "retry",
          error: new AppError("MODEL_TRUNCATED"),
          retryAfterMs: null,
          increaseTokens: true,
        };
      }
      return { kind: "fail", error: new AppError("MODEL_TRUNCATED") };
    }

    if (typeof content !== "string" || content.trim().length === 0) {
      if (!parseRetryUsed) {
        return {
          kind: "retry",
          error: new AppError("MODEL_INVALID_JSON", {
            message: "The model returned an empty response.",
          }),
          retryAfterMs: null,
          increaseTokens: false,
        };
      }
      return {
        kind: "fail",
        error: new AppError("MODEL_INVALID_JSON", {
          message: "The model returned an empty response.",
        }),
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content) as unknown;
    } catch (error) {
      if (!parseRetryUsed) {
        return {
          kind: "retry",
          error: new AppError("MODEL_INVALID_JSON", { cause: error }),
          retryAfterMs: null,
          increaseTokens: false,
        };
      }
      return { kind: "fail", error: new AppError("MODEL_INVALID_JSON", { cause: error }) };
    }

    const headerRequestId = response.headers.get("x-request-id");
    const providerRequestId =
      typeof payload.id === "string" ? payload.id : (headerRequestId ?? null);

    return {
      kind: "success",
      result: {
        json: parsed,
        rawContent: content,
        finishReason,
        usage: extractUsage(payload),
        providerRequestId,
      },
    };
  };

  let attempt = 0;

  while (attempt < maxAttempts) {
    attempt += 1;
    const outcome = await runAttempt();

    if (outcome.kind === "success") {
      return { ...outcome.result, attempts: attempt, durationMs: Date.now() - startedAt };
    }

    if (outcome.kind === "fail") throw outcome.error;

    if (outcome.error.code === "MODEL_TRUNCATED") tokensIncreased = true;
    if (outcome.error.code === "MODEL_INVALID_JSON") parseRetryUsed = true;

    if (attempt >= maxAttempts) throw outcome.error;

    if (outcome.increaseTokens) maxTokens = TRUNCATION_RETRY_MAX_TOKENS;
    const delay = outcome.retryAfterMs ?? computeBackoffMs(attempt);
    await sleep(delay);
  }

  throw new AppError("MODEL_SERVER_ERROR");
}
