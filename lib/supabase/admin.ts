/**
 * Server-only privileged Supabase client backed by `SUPABASE_SECRET_KEY`.
 *
 * The secret key bypasses Row-Level Security, so this client may only be used
 * after the caller has been authenticated and ownership has been verified.
 * Never import this module from a Client Component (`server-only` enforces it).
 */

import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getServerEnv } from "@/lib/env/server";

import type { Database } from "./database.types";
import type { TypedSupabaseClient } from "./types";

export type AdminSupabaseClient = TypedSupabaseClient;

let cachedAdminClient: AdminSupabaseClient | null = null;

export function createAdminClient(): AdminSupabaseClient {
  if (cachedAdminClient === null) {
    const env = getServerEnv();
    cachedAdminClient = createClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.SUPABASE_SECRET_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );
  }
  return cachedAdminClient;
}
