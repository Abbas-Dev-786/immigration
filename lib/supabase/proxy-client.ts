/**
 * Supabase client bound to a `NextRequest`/`NextResponse` pair, used only by
 * the root `proxy.ts` to refresh sessions and propagate auth cookies (plus the
 * cache headers that `@supabase/ssr` requires alongside them).
 */

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getPublicEnv } from "@/lib/env/public";

import type { Database } from "./database.types";
import type { TypedSupabaseClient } from "./types";

export interface ProxySupabaseContext {
  readonly supabase: TypedSupabaseClient;
  /** Returns the latest response carrying any refreshed auth cookies. */
  readonly getResponse: () => NextResponse;
}

export function createProxySupabaseClient(request: NextRequest): ProxySupabaseContext {
  const env = getPublicEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers)) {
            response.headers.set(key, value);
          }
        },
      },
    },
  );

  return {
    supabase,
    getResponse: () => response,
  };
}
