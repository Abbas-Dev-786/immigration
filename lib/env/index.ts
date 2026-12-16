/**
 * Client-safe env barrel: re-exports the public accessor and schema types.
 * Server code should import `getServerEnv` from `@/lib/env/server` directly.
 */

export { getPublicEnv } from "./public";
export {
  DEFAULT_FIREWORKS_BASE_URL,
  parsePublicEnv,
  parseServerEnv,
  publicEnvSchema,
  serverEnvSchema,
} from "./schema";
export type { PublicEnv, ServerEnv } from "./schema";
