import type {
  DocumentRow,
  DocumentVersionKind,
  DocumentVersionRow,
} from "@/lib/supabase/database.types"

export interface ReviewPacketDocumentPlanEntry {
  readonly zipPath: string
  readonly storagePath: string
  readonly filename: string
  readonly sourceKind: "original" | "prepared"
  readonly sourceDocumentId: string | null
  readonly versionId: string | null
  readonly versionKind: DocumentVersionKind | null
}

function safeZipFilename(rawFilename: string): string {
  const base = rawFilename.split(/[\\/]/).pop() ?? ""
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .trim()
    .replace(/^\.+/, "")
  return (cleaned || "document").slice(0, 180)
}

function uniqueZipPath(
  directory: string,
  filename: string,
  used: Set<string>
): string {
  const dot = filename.lastIndexOf(".")
  const stem = dot > 0 ? filename.slice(0, dot) : filename
  const extension = dot > 0 ? filename.slice(dot) : ""
  let candidate = `${directory}/${filename}`
  let suffix = 2
  while (used.has(candidate.toLowerCase())) {
    candidate = `${directory}/${stem} (${String(suffix)})${extension}`
    suffix += 1
  }
  used.add(candidate.toLowerCase())
  return candidate
}

/**
 * Chooses prepared derivatives when available and falls back to the immutable
 * original for any document that has not been prepared yet.
 */
export function planReviewPacketEntries(
  documents: readonly DocumentRow[],
  versions: readonly DocumentVersionRow[]
): ReviewPacketDocumentPlanEntry[] {
  const usedPaths = new Set<string>()
  const coveredSourceIds = new Set<string>()
  const entries: ReviewPacketDocumentPlanEntry[] = []

  for (const version of versions) {
    const filename = safeZipFilename(version.filename)
    entries.push({
      zipPath: uniqueZipPath(
        `documents/prepared/${version.kind}`,
        filename,
        usedPaths
      ),
      storagePath: version.storage_path,
      filename,
      sourceKind: "prepared",
      sourceDocumentId: version.source_document_id,
      versionId: version.id,
      versionKind: version.kind,
    })
    if (version.source_document_id !== null) {
      coveredSourceIds.add(version.source_document_id)
    }
  }

  for (const document of documents) {
    if (coveredSourceIds.has(document.id)) continue
    const filename = safeZipFilename(document.filename)
    entries.push({
      zipPath: uniqueZipPath("documents/originals", filename, usedPaths),
      storagePath: document.storage_path,
      filename,
      sourceKind: "original",
      sourceDocumentId: document.id,
      versionId: null,
      versionKind: null,
    })
  }

  return entries
}
