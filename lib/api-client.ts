/**
 * Browser-side JSON API helper.
 * Parses the typed `{ error: { code, message, details } }` envelope produced by
 * Route Handlers and throws a typed `ApiClientError`.
 */

import type { ErrorBody } from "@/lib/errors";

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

function isErrorBody(value: unknown): value is ErrorBody {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { error?: unknown };
  if (typeof candidate.error !== "object" || candidate.error === null) return false;
  const error = candidate.error as { code?: unknown; message?: unknown };
  return typeof error.code === "string" && typeof error.message === "string";
}

/** Parses the typed error envelope from a failed response (or returns a generic error). */
export async function readApiError(response: Response): Promise<ApiClientError> {
  try {
    const body: unknown = await response.json();
    if (isErrorBody(body)) {
      return new ApiClientError(body.error.message, body.error.code, response.status);
    }
  } catch {
    // Non-JSON error body — fall through to the generic message.
  }
  return new ApiClientError(`Request failed (${response.status}).`, "UNKNOWN", response.status);
}

export async function apiRequest<TResponse>(
  input: string,
  init?: RequestInit,
): Promise<TResponse> {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch {
    throw new ApiClientError(
      "Network error — check your connection and try again.",
      "NETWORK_ERROR",
      0,
    );
  }

  if (!response.ok) {
    throw await readApiError(response);
  }

  if (response.status === 204) {
    return undefined as TResponse;
  }

  return (await response.json()) as TResponse;
}
