/**
 * Request-scoped Supabase client for Server Components, Server Actions and
 * Route Handlers. Uses the publishable key plus the signed-in user's cookies,
 * so every query is subject to Row-Level Security.
 *
 * A new client must be created for each request — never cache it across
 * requests (see `@supabase/ssr` guidance).
 */

import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getPublicEnv } from "@/lib/env/public";

import type { Database } from "./database.types";
import type { TypedSupabaseClient } from "./types";

export async function createServerSupabaseClient(): Promise<TypedSupabaseClient> {
  const cookieStore = await cookies();
  const env = getPublicEnv();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet, headers) {
          void headers; // Cache headers are applied on the response in proxy-client.ts.
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component, where cookies are read-only.
            // `proxy.ts` refreshes sessions before rendering, so this is safe.
          }
        },
      },
    },
  );
}
