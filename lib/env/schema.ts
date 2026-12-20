/**
 * Pure environment schemas and parsers (no `process.env` access here so they
 * can be unit-tested and reused by both the server and public env modules).
 *
 * See `plans/02-architecture-and-contracts.md` §2 for the authoritative list.
 */

import { z } from "zod"

export const DEFAULT_FIREWORKS_BASE_URL =
  "https://api.fireworks.ai/inference/v1"

/**
 * Reads an optional integer from an environment string, applying bounds and a
 * fallback when the variable is unset or blank.
 */
function envInteger(min: number, max: number, fallback: number) {
  return z.preprocess((value: unknown): unknown => {
    if (value === undefined || value === null) return undefined
    if (typeof value === "string") {
      const trimmed = value.trim()
      if (trimmed === "") return undefined
      return Number(trimmed)
    }
    return value
  }, z.number().int().min(min).max(max).default(fallback))
}

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({
    error: "NEXT_PUBLIC_SUPABASE_URL must be a valid URL.",
  }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .trim()
    .min(1, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required."),
})

export type PublicEnv = z.infer<typeof publicEnvSchema>

export const serverEnvSchema = z.object({
  // Fireworks (server-only)
  FIREWORKS_API_KEY: z.string().trim().min(1, "FIREWORKS_API_KEY is required."),
  FIREWORKS_MODEL_ID: z
    .string()
    .trim()
    .min(1, "FIREWORKS_MODEL_ID is required.")
    .refine((value) => value.toLowerCase() !== "auto", {
      error: "FIREWORKS_MODEL_ID must be a pinned model ID, not 'auto'.",
    }),
  FIREWORKS_BASE_URL: z.url().default(DEFAULT_FIREWORKS_BASE_URL),

  // Supabase (public URL/key are also read by the browser client)
  NEXT_PUBLIC_SUPABASE_URL: z.url({
    error: "NEXT_PUBLIC_SUPABASE_URL must be a valid URL.",
  }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .trim()
    .min(1, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required."),
  SUPABASE_SECRET_KEY: z
    .string()
    .trim()
    .min(1, "SUPABASE_SECRET_KEY is required.")
    .refine((value) => !value.startsWith("NEXT_PUBLIC_"), {
      error: "SUPABASE_SECRET_KEY must be a server-only secret.",
    }),

  // Processing controls (optional overrides with safe defaults)
  MAX_DOCUMENTS_PER_CASE: envInteger(1, 12, 12),
  MAX_ACTIVE_CASES: envInteger(1, 10000, 100),
  MAX_FILE_SIZE_MB: envInteger(1, 10, 10),
  MAX_PAGES_PER_DOCUMENT: envInteger(1, 10, 3),
  MAX_CONCURRENT_DOCUMENTS: envInteger(1, 8, 4),
  MODEL_REQUEST_TIMEOUT_MS: envInteger(5_000, 120_000, 60_000),
  MODEL_MAX_RETRIES: envInteger(0, 5, 2),

  // Client document preparation and deterministic QA controls
  PREPARED_MAX_FILE_SIZE_MB: envInteger(1, 25, 4),
  PREPARED_IMAGE_MAX_EDGE_PX: envInteger(400, 4000, 1600),
  PREPARED_PDF_PAGES_PER_PART: envInteger(1, 20, 5),
  STALE_FINANCIAL_DOCUMENT_DAYS: envInteger(30, 365, 90),
})

export type ServerEnv = z.infer<typeof serverEnvSchema>

function formatIssues(issues: readonly z.core.$ZodIssue[]): string {
  return issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "(root)"
      return `${path}: ${issue.message}`
    })
    .join("; ")
}

export function parsePublicEnv(
  raw: Record<string, string | undefined>
): PublicEnv {
  const parsed = publicEnvSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error(
      `Invalid public environment configuration — ${formatIssues(parsed.error.issues)}`
    )
  }
  return parsed.data
}

export function parseServerEnv(
  raw: Record<string, string | undefined>
): ServerEnv {
  const parsed = serverEnvSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error(
      `Invalid server environment configuration — ${formatIssues(parsed.error.issues)}`
    )
  }
  return parsed.data
}
