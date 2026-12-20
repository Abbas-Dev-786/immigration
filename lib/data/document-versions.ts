import "server-only"

import { AppError } from "@/lib/errors"
import type { TypedSupabaseClient } from "@/lib/supabase/types"
import type {
  DocumentVersionInsert,
  DocumentVersionRow,
} from "@/lib/supabase/database.types"

export async function listDocumentVersions(
  supabase: TypedSupabaseClient,
  caseId: string
): Promise<DocumentVersionRow[]> {
  const { data, error } = await supabase
    .from("document_versions")
    .select("*")
    .eq("case_id", caseId)
    .order("created_at", { ascending: true })
    .order("filename", { ascending: true })

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load prepared document versions.",
      cause: error,
    })
  }
  return data ?? []
}

export async function getDocumentVersionById(
  supabase: TypedSupabaseClient,
  caseId: string,
  versionId: string
): Promise<DocumentVersionRow | null> {
  const { data, error } = await supabase
    .from("document_versions")
    .select("*")
    .eq("case_id", caseId)
    .eq("id", versionId)
    .maybeSingle()

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load the prepared document version.",
      cause: error,
    })
  }
  return data ?? null
}

export async function deleteDocumentVersionsForCase(
  admin: TypedSupabaseClient,
  caseId: string
): Promise<void> {
  const { error } = await admin
    .from("document_versions")
    .delete()
    .eq("case_id", caseId)
  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not clear previous prepared document versions.",
      cause: error,
    })
  }
}

export async function insertDocumentVersion(
  admin: TypedSupabaseClient,
  input: DocumentVersionInsert
): Promise<DocumentVersionRow> {
  const { data, error } = await admin
    .from("document_versions")
    .insert(input)
    .select("*")
    .single()

  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not save the prepared document version.",
      cause: error ?? undefined,
    })
  }
  return data
}
