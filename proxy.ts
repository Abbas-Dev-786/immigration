/**
 * Next.js 16 Proxy (formerly middleware).
 *
 * Responsibilities:
 *  1. Refresh the Supabase session (cookies) on every navigation and API call.
 *  2. Redirect unauthenticated visitors away from protected case routes.
 *  3. Redirect authenticated users away from the login/signup pages.
 *
 * Authorization is enforced again inside every page and Route Handler; the
 * proxy is an optimistic UX guard, not the security boundary.
 */

import { NextResponse, type NextRequest } from "next/server";

import { createProxySupabaseClient } from "@/lib/supabase/proxy-client";

const PROTECTED_PREFIXES = ["/cases"] as const;
const AUTH_PAGES = ["/login", "/signup"] as const;

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.some((page) => pathname === page);
}

function redirectPreservingSessionCookies(
  request: NextRequest,
  sessionResponse: NextResponse,
  target: { readonly pathname: string; readonly search?: string },
): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = target.pathname;
  url.search = target.search ?? "";

  const redirectResponse = NextResponse.redirect(url);
  for (const cookie of sessionResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { supabase, getResponse } = createProxySupabaseClient(request);

  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = data !== null;
  const { pathname, search } = request.nextUrl;

  if (!isAuthenticated && isProtectedPath(pathname)) {
    const next = `${pathname}${search}`;
    return redirectPreservingSessionCookies(request, getResponse(), {
      pathname: "/login",
      search: `?next=${encodeURIComponent(next)}`,
    });
  }

  if (isAuthenticated && isAuthPage(pathname)) {
    return redirectPreservingSessionCookies(request, getResponse(), { pathname: "/cases" });
  }

  return getResponse();
}

export const config = {
  // API routes are excluded: every Route Handler verifies the session itself
  // with `getClaims()`, and excluding them avoids the proxy's request-body
  // buffering limit for document uploads.
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
