/**
 * Document data access.
 */

import "server-only";

import { AppError } from "@/lib/errors";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";
import type { TypedSupabaseClient } from "@/lib/supabase/types";
import type { DocumentInsert, DocumentRow, DocumentUpdate } from "@/lib/supabase/database.types";

export async function listDocuments(
  supabase: TypedSupabaseClient,
  caseId: string,
): Promise<DocumentRow[]> {
  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .eq("case_id", caseId)
    .order("created_at", { ascending: true });

  if (error) {
    throw new AppError("DB_ERROR", { message: "Could not load documents.", cause: error });
  }
  return data ?? [];
}

export async function getDocumentById(
  supabase: TypedSupabaseClient,
  caseId: string,
  documentId: string,
): Promise<DocumentRow | null> {
  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .eq("case_id", caseId)
    .eq("id", documentId)
    .maybeSingle();

  if (error) {
    throw new AppError("DB_ERROR", { message: "Could not load the document.", cause: error });
  }
  return data ?? null;
}

export async function findDocumentBySha(
  supabase: TypedSupabaseClient,
  caseId: string,
  sha256: string,
): Promise<DocumentRow | null> {
  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .eq("case_id", caseId)
    .eq("file_sha256", sha256)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new AppError("DB_ERROR", { message: "Could not check for duplicate documents.", cause: error });
  }
  return data ?? null;
}

export async function insertDocument(
  admin: AdminSupabaseClient,
  input: DocumentInsert,
): Promise<DocumentRow> {
  const { data, error } = await admin.from("documents").insert(input).select("*").single();
  if (error || data === null) {
    throw new AppError("DB_ERROR", { message: "Could not save the document record.", cause: error ?? undefined });
  }
  return data;
}

export async function updateDocumentStatus(
  admin: AdminSupabaseClient,
  documentId: string,
  patch: DocumentUpdate,
): Promise<void> {
  const { error } = await admin.from("documents").update(patch).eq("id", documentId);
  if (error) {
    throw new AppError("DB_ERROR", { message: "Could not update the document.", cause: error });
  }
}

export async function deleteDocument(admin: AdminSupabaseClient, documentId: string): Promise<void> {
  const { error } = await admin.from("documents").delete().eq("id", documentId);
  if (error) {
    throw new AppError("DB_ERROR", { message: "Could not delete the document.", cause: error });
  }
}
