/**
 * Case data access.
 * Reads take the request-scoped SSR client (RLS enforced); writes take the
 * admin client after the caller has verified ownership.
 */

import "server-only"

import { AppError } from "@/lib/errors"
import type { AdminSupabaseClient } from "@/lib/supabase/admin"
import type { TypedSupabaseClient } from "@/lib/supabase/types"
import type { CaseRow, CaseStatus } from "@/lib/supabase/database.types"

export interface CreateCaseInput {
  readonly title: string
  readonly description?: string | null
  readonly clientId?: string | null
  readonly templateKey?: string | null
  readonly playbookKey?: string | null
  readonly playbookVersion?: string | null
}

export async function listCases(
  supabase: TypedSupabaseClient
): Promise<CaseRow[]> {
  const { data, error } = await supabase
    .from("cases")
    .select("*")
    .order("created_at", { ascending: false })

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load cases.",
      cause: error,
    })
  }
  return data ?? []
}

export async function getCaseById(
  supabase: TypedSupabaseClient,
  caseId: string
): Promise<CaseRow | null> {
  const { data, error } = await supabase
    .from("cases")
    .select("*")
    .eq("id", caseId)
    .maybeSingle()

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load the case.",
      cause: error,
    })
  }
  return data ?? null
}

export async function createCase(
  admin: AdminSupabaseClient,
  ownerId: string,
  input: CreateCaseInput
): Promise<CaseRow> {
  const { data, error } = await admin
    .from("cases")
    .insert({
      owner_id: ownerId,
      title: input.title,
      description: input.description ?? null,
      status: "draft",
      is_synthetic: true,
      client_id: input.clientId ?? null,
      template_key: input.templateKey ?? null,
      playbook_key: input.playbookKey ?? null,
      playbook_version: input.playbookVersion ?? null,
    })
    .select("*")
    .single()

  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not create the case.",
      cause: error ?? undefined,
    })
  }
  return data
}

export async function updateCaseStatus(
  admin: AdminSupabaseClient,
  caseId: string,
  status: CaseStatus
): Promise<void> {
  const { error } = await admin
    .from("cases")
    .update({ status })
    .eq("id", caseId)
  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not update the case status.",
      cause: error,
    })
  }
}

/** Deletes a case via the RLS-scoped client (owner policy enforces access). */
export async function deleteCase(
  supabase: TypedSupabaseClient,
  caseId: string
): Promise<void> {
  const { error } = await supabase.from("cases").delete().eq("id", caseId)
  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not delete the case.",
      cause: error,
    })
  }
}

export async function countActiveCases(
  admin: AdminSupabaseClient,
  ownerId: string
): Promise<number> {
  const { count, error } = await admin
    .from("cases")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId)
    .in("status", ["draft", "processing", "review"])

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not check the active case count.",
      cause: error,
    })
  }
  return count ?? 0
}
