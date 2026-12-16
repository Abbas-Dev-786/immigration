import { afterEach, describe, expect, it, vi } from "vitest";

import { AppError, isAppError } from "@/lib/errors";
import { chatJson } from "@/lib/inference/fireworks";
import type { ChatJsonRequest } from "@/lib/inference/types";

type FetchMock = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

const REQUEST: ChatJsonRequest = {
  schemaName: "extraction_schema_v1",
  schema: { type: "object" },
  messages: [{ role: "user", content: "Extract." }],
};

function completionResponse(
  content: string,
  options: { finishReason?: string; headers?: Record<string, string> } = {},
): Response {
  return new Response(
    JSON.stringify({
      id: "req_test",
      choices: [{ message: { content }, finish_reason: options.finishReason ?? "stop" }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
    },
  );
}

function installFetchMock(): ReturnType<typeof vi.fn<FetchMock>> {
  const fetchMock = vi.fn<FetchMock>();
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function requestBodyAt(fetchMock: ReturnType<typeof vi.fn<FetchMock>>, index: number): Record<string, unknown> {
  const call = fetchMock.mock.calls[index];
  const init = call?.[1];
  return JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
}

async function captureAppError(run: () => Promise<unknown>): Promise<AppError> {
  try {
    await run();
  } catch (error) {
    if (isAppError(error)) return error;
    throw error;
  }
  throw new Error("Expected an AppError to be thrown");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("chatJson (Fireworks adapter)", () => {
  it("sends a pinned-model json_schema request and returns parsed JSON with usage", async () => {
    const fetchMock = installFetchMock();
    fetchMock.mockResolvedValueOnce(completionResponse('{"ok":true}'));

    const result = await chatJson(REQUEST);

    expect(result.json).toEqual({ ok: true });
    expect(result.attempts).toBe(1);
    expect(result.finishReason).toBe("stop");
    expect(result.providerRequestId).toBe("req_test");
    expect(result.usage).toEqual({ promptTokens: 10, completionTokens: 5, totalTokens: 15 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://api.fireworks.ai/inference/v1/chat/completions");
    const headers = init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer fw_test_key");

    const body = requestBodyAt(fetchMock, 0);
    expect(body.model).toBe("accounts/fireworks/models/glm-5p3-flash");
    expect(body.temperature).toBe(0);
    expect(body.response_format).toEqual({
      type: "json_schema",
      json_schema: { name: "extraction_schema_v1", schema: { type: "object" } },
    });
  });

  it("retries a 429 response (honouring Retry-After) and succeeds", async () => {
    const fetchMock = installFetchMock();
    fetchMock
      .mockResolvedValueOnce(new Response("rate limited", { status: 429, headers: { "retry-after": "0.01" } }))
      .mockResolvedValueOnce(completionResponse('{"ok":true}'));

    const result = await chatJson(REQUEST);

    expect(result.attempts).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries a 500 server error and succeeds", async () => {
    const fetchMock = installFetchMock();
    fetchMock
      .mockResolvedValueOnce(new Response("server error", { status: 500 }))
      .mockResolvedValueOnce(completionResponse('{"ok":true}'));

    const result = await chatJson(REQUEST);

    expect(result.attempts).toBe(2);
  });

  it("fails fast on a non-retryable 400 response", async () => {
    const fetchMock = installFetchMock();
    fetchMock.mockResolvedValueOnce(new Response("bad request", { status: 400 }));

    const error = await captureAppError(() => chatJson(REQUEST));

    expect(error.code).toBe("MODEL_SERVER_ERROR");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("classifies repeated timeouts as MODEL_TIMEOUT after retries", async () => {
    const fetchMock = installFetchMock();
    const timeout = (): Promise<Response> =>
      Promise.reject(new DOMException("The operation timed out.", "TimeoutError"));
    fetchMock.mockImplementation(timeout);

    const error = await captureAppError(() => chatJson(REQUEST));

    expect(error.code).toBe("MODEL_TIMEOUT");
    expect(error.retryable).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3); // 1 + MODEL_MAX_RETRIES (2)
  }, 15_000);

  it("retries a truncated response once with a larger token budget", async () => {
    const fetchMock = installFetchMock();
    fetchMock
      .mockResolvedValueOnce(completionResponse('{"partial":', { finishReason: "length" }))
      .mockResolvedValueOnce(completionResponse('{"ok":true}'));

    const result = await chatJson(REQUEST);

    expect(result.attempts).toBe(2);
    expect(requestBodyAt(fetchMock, 0).max_tokens).toBe(4096);
    expect(requestBodyAt(fetchMock, 1).max_tokens).toBe(8192);
  });

  it("fails with MODEL_TRUNCATED when the retry is also truncated", async () => {
    const fetchMock = installFetchMock();
    fetchMock.mockImplementation(() =>
      Promise.resolve(completionResponse('{"partial":', { finishReason: "length" })),
    );

    const error = await captureAppError(() => chatJson(REQUEST));

    expect(error.code).toBe("MODEL_TRUNCATED");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries malformed JSON once, then fails with MODEL_INVALID_JSON", async () => {
    const fetchMock = installFetchMock();
    fetchMock
      .mockResolvedValueOnce(completionResponse("not json"))
      .mockResolvedValueOnce(completionResponse("still not json"));

    const error = await captureAppError(() => chatJson(REQUEST));

    expect(error.code).toBe("MODEL_INVALID_JSON");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("recovers when the second attempt returns valid JSON", async () => {
    const fetchMock = installFetchMock();
    fetchMock
      .mockResolvedValueOnce(completionResponse("not json"))
      .mockResolvedValueOnce(completionResponse('{"ok":true}'));

    const result = await chatJson(REQUEST);

    expect(result.json).toEqual({ ok: true });
    expect(result.attempts).toBe(2);
  });
});
