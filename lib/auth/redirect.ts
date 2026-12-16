/**
 * Safe post-authentication redirect validation.
 * Only same-origin absolute paths are allowed; auth pages and protocol-relative
 * URLs are rejected to prevent open-redirect abuse.
 */

const DEFAULT_AUTH_REDIRECT = "/cases";
const AUTH_PATHS = ["/login", "/signup"] as const;

export function safeRedirectPath(
  candidate: string | null | undefined,
  fallback: string = DEFAULT_AUTH_REDIRECT,
): string {
  if (typeof candidate !== "string") return fallback;

  const trimmed = candidate.trim();
  if (trimmed.length === 0) return fallback;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (trimmed.includes("\\") || trimmed.includes("\n") || trimmed.includes("\r")) return fallback;

  const isAuthPath = AUTH_PATHS.some(
    (path) => trimmed === path || trimmed.startsWith(`${path}?`) || trimmed.startsWith(`${path}/`),
  );
  if (isAuthPath) return fallback;

  return trimmed;
}
