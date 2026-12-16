/**
 * Server-side authentication and authorization helpers.
 *
 * Identity is always derived from verified JWT claims (`auth.getClaims()`),
 * never from `getSession()` or user-editable metadata.
 */

import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { getCaseById } from "@/lib/data/cases";
import { AppError } from "@/lib/errors";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { TypedSupabaseClient } from "@/lib/supabase/types";
import type { AuthUser, CaseRow } from "@/lib/types";

export async function getOptionalUser(): Promise<AuthUser | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error !== null || data === null) return null;

  const claims = data.claims;
  if (typeof claims.sub !== "string" || claims.sub.length === 0) return null;

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
  };
}

/** For Route Handlers and Server Actions: throws `UNAUTHENTICATED`. */
export const requireUser = cache(async (): Promise<AuthUser> => {
  const user = await getOptionalUser();
  if (user === null) throw new AppError("UNAUTHENTICATED");
  return user;
});

/** For pages/layouts: redirects guests to `/login`. */
export const requirePageUser = cache(async (): Promise<AuthUser> => {
  const user = await getOptionalUser();
  if (user === null) redirect("/login");
  return user;
});

export interface CaseAccessContext {
  readonly user: AuthUser;
  readonly supabase: TypedSupabaseClient;
  readonly caseRow: CaseRow;
}

/**
 * Verifies the signed-in user owns the case (via the RLS-scoped client) and
 * returns everything Route Handlers need. Foreign or missing cases both yield
 * `NOT_FOUND` so resource existence is never disclosed.
 */
export async function requireCaseOwner(caseId: string): Promise<CaseAccessContext> {
  const user = await requireUser();
  const supabase = await createServerSupabaseClient();
  const caseRow = await getCaseById(supabase, caseId);

  if (caseRow === null) {
    throw new AppError("NOT_FOUND", { message: "The requested case was not found." });
  }

  return { user, supabase, caseRow };
}
