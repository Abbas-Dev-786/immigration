/**
 * JSON response helpers for Route Handlers.
 */

import { NextResponse } from "next/server";

import { toAppError, toErrorBody, type ErrorBody } from "@/lib/errors";

export function jsonResponse<TBody>(
  body: TBody,
  init?: { readonly status?: number },
): NextResponse<TBody> {
  return NextResponse.json(body, { status: init?.status ?? 200 });
}

export function noContentResponse(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

export function errorResponse(error: unknown): NextResponse<ErrorBody> {
  const appError = toAppError(error);
  return NextResponse.json(toErrorBody(appError), { status: appError.status });
}
