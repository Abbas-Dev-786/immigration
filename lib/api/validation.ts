/**
 * Request-body parsing with Zod. Invalid payloads become a typed
 * `VALIDATION_ERROR` whose details list field-level issues.
 */

import type { z } from "zod";

import { AppError } from "@/lib/errors";

export async function parseJsonBody<TSchema extends z.ZodType>(
  request: Request,
  schema: TSchema,
): Promise<z.infer<TSchema>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch (cause) {
    throw new AppError("VALIDATION_ERROR", {
      message: "Request body must be valid JSON.",
      cause,
    });
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", {
      details: {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
  }

  return parsed.data;
}
