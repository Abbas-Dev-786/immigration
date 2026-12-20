import type {
  DocumentRow,
  DocumentVersionRow,
} from "@/lib/supabase/database.types"

export interface PreparationManifestEntry {
  readonly id: string
  readonly filename: string
  readonly kind: DocumentVersionRow["kind"]
  readonly sourceDocumentId: string | null
  readonly sourceFilename: string | null
  readonly checklistItemId: string | null
  readonly sizeBytes: number
  readonly pageCount: number | null
  readonly mimeType: string
  readonly sha256: string
  readonly preparationVersion: string
  readonly createdAt: string
  readonly metadata: DocumentVersionRow["metadata"]
}

export interface PreparationManifest {
  readonly caseTitle: string
  readonly generatedAt: string
  readonly versions: readonly PreparationManifestEntry[]
}

export function buildPreparationManifest(params: {
  readonly caseTitle: string
  readonly generatedAt: string
  readonly documents: readonly DocumentRow[]
  readonly versions: readonly DocumentVersionRow[]
}): PreparationManifest {
  const documentById = new Map(
    params.documents.map((document) => [document.id, document] as const)
  )
  return {
    caseTitle: params.caseTitle,
    generatedAt: params.generatedAt,
    versions: params.versions.map((version) => ({
      id: version.id,
      filename: version.filename,
      kind: version.kind,
      sourceDocumentId: version.source_document_id,
      sourceFilename:
        version.source_document_id === null
          ? null
          : (documentById.get(version.source_document_id)?.filename ?? null),
      checklistItemId: version.checklist_item_id,
      sizeBytes: version.size_bytes,
      pageCount: version.page_count,
      mimeType: version.mime_type,
      sha256: version.sha256,
      preparationVersion: version.preparation_version,
      createdAt: version.created_at,
      metadata: version.metadata,
    })),
  }
}

function escapeMarkdown(value: unknown): string {
  return String(value ?? "—")
    .replace(/[&<>"']/g, (character) => {
      switch (character) {
        case "&":
          return "&amp;"
        case "<":
          return "&lt;"
        case ">":
          return "&gt;"
        case '"':
          return "&quot;"
        default:
          return "&apos;"
      }
    })
    .replace(/[\\`*_{}\[\]()#+!|]/g, "\\$&")
    .replace(/[\r\n\u2028\u2029]+/g, "\\n")
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function renderPreparationManifestMarkdown(
  manifest: PreparationManifest
): string {
  const lines: string[] = []
  lines.push("# Prepared document manifest", "")
  lines.push(`Case: ${escapeMarkdown(manifest.caseTitle)}`, "")
  lines.push(`Generated: ${escapeMarkdown(manifest.generatedAt)}`, "")
  lines.push(
    "Original uploads remain unchanged. This manifest records derived preparation copies for consultant review and is not legal advice or an approval assessment.",
    ""
  )
  lines.push(
    "| Derived file | Kind | Source | Pages | Size | SHA-256 |",
    "|---|---|---|---:|---:|---|"
  )
  for (const version of manifest.versions) {
    lines.push(
      `| ${escapeMarkdown(version.filename)} | ${escapeMarkdown(version.kind)} | ${escapeMarkdown(version.sourceFilename ?? "Package of multiple sources")} | ${escapeMarkdown(version.pageCount)} | ${escapeMarkdown(formatBytes(version.sizeBytes))} | ${escapeMarkdown(version.sha256)} |`
    )
  }
  lines.push(
    "",
    "No files are submitted to a government authority by this product.",
    ""
  )
  return lines.join("\n")
}
