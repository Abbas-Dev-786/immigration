import "server-only"

import {
  detectDocumentReuse,
  type DocumentReuseAlert,
} from "@/lib/document-reuse/detect"
import { AppError } from "@/lib/errors"
import type { TypedSupabaseClient } from "@/lib/supabase/types"

interface ReuseDocumentQueryRow {
  readonly id: string
  readonly case_id: string
  readonly filename: string
  readonly file_sha256: string
  readonly created_at: string
}

export async function listDocumentReuseAlerts(
  supabase: TypedSupabaseClient,
  currentCaseId: string
): Promise<DocumentReuseAlert[]> {
  const { data: currentDocuments, error: currentError } = await supabase
    .from("documents")
    .select("id, case_id, filename, file_sha256, created_at")
    .eq("case_id", currentCaseId)

  if (currentError) {
    throw new AppError("DB_ERROR", {
      message: "Could not check document reuse.",
      cause: currentError,
    })
  }
  const hashes = [
    ...new Set(
      ((currentDocuments ?? []) as ReuseDocumentQueryRow[]).map(
        (document) => document.file_sha256
      )
    ),
  ]
  if (hashes.length === 0) return []

  const [casesResult, matchesResult] = await Promise.all([
    supabase.from("cases").select("id, title"),
    supabase
      .from("documents")
      .select("id, case_id, filename, file_sha256, created_at")
      .in("file_sha256", hashes),
  ])
  if (casesResult.error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load workspace cases for reuse checks.",
      cause: casesResult.error,
    })
  }
  if (matchesResult.error) {
    throw new AppError("DB_ERROR", {
      message: "Could not check document reuse across cases.",
      cause: matchesResult.error,
    })
  }

  return detectDocumentReuse({
    currentCaseId,
    cases: (casesResult.data ?? []).map((caseRow) => ({
      id: caseRow.id,
      title: caseRow.title,
    })),
    documents: ((matchesResult.data ?? []) as ReuseDocumentQueryRow[]).map(
      (document) => ({
        id: document.id,
        caseId: document.case_id,
        filename: document.filename,
        fileSha256: document.file_sha256,
        createdAt: document.created_at,
      })
    ),
  })
}
