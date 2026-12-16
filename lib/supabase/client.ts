/**
 * Browser-side Supabase client (publishable key only; RLS is enforced).
 * Use from Client Components. The client is a singleton for the tab.
 */

import { createBrowserClient } from "@supabase/ssr";

import { getPublicEnv } from "@/lib/env/public";

import type { Database } from "./database.types";
import type { TypedSupabaseClient } from "./types";

let browserClient: TypedSupabaseClient | null = null;

export function createBrowserSupabaseClient(): TypedSupabaseClient {
  if (browserClient === null) {
    const env = getPublicEnv();
    browserClient = createBrowserClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    );
  }
  return browserClient;
}
