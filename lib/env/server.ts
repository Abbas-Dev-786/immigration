/**
 * Server-only environment accessors.
 *
 * `import "server-only"` makes any accidental import from a Client Component
 * fail at build time. Secrets must never be exposed through `NEXT_PUBLIC_*`.
 */

import "server-only";

import { parseServerEnv, type ServerEnv } from "./schema";

let cachedServerEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedServerEnv === null) {
    cachedServerEnv = parseServerEnv(process.env);
  }
  return cachedServerEnv;
}
