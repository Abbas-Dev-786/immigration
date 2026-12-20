/**
 * Deterministic, filesystem-safe names for derived documents.
 * These names are intentionally generated from checklist metadata and source
 * stems; originals keep their uploaded filename and storage path unchanged.
 */

export type PreparedVariant = "normalized" | "page" | "package"

export interface PreparedFilenameInput {
  readonly itemOrder: number | null
  readonly itemTitle: string
  readonly sourceFilename: string
  readonly variant: PreparedVariant
  readonly pageStart?: number
  readonly pageEnd?: number
  readonly extension: string
  readonly version: string
}

export function slugifyFileSegment(raw: string, maxLength: number): string {
  const normalized = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "")
  return normalized.length > 0 ? normalized : "document"
}

function stripExtension(filename: string): string {
  const lastDot = filename.lastIndexOf(".")
  return lastDot > 0 ? filename.slice(0, lastDot) : filename
}

function versionLabel(version: string): string {
  const match = /^prep_?v(\d+)$/i.exec(version)
  if (match?.[1] !== undefined) return `v${match[1]}`
  const prepMatch = /^prep_v(\d+)$/i.exec(version)
  if (prepMatch?.[1] !== undefined) return `v${prepMatch[1]}`
  return slugifyFileSegment(version, 16)
}

export function preparedFilename(input: PreparedFilenameInput): string {
  const order =
    input.itemOrder === null
      ? "unassigned"
      : String(input.itemOrder + 1).padStart(2, "0")
  const itemSlug = slugifyFileSegment(input.itemTitle, 42)
  const extension = input.extension.replace(/^\./, "").toLowerCase() || "bin"
  const version = versionLabel(input.version)

  if (input.variant === "package") {
    return `${order}-${itemSlug}__package-${version}.${extension}`
  }

  const sourceSlug = slugifyFileSegment(
    stripExtension(input.sourceFilename),
    34
  )
  if (input.variant === "page") {
    const start = input.pageStart ?? 1
    const end = input.pageEnd ?? start
    const range =
      end > start ? `p${String(start)}-${String(end)}` : `p${String(start)}`
    return `${order}-${itemSlug}__${sourceSlug}-${range}-${version}.${extension}`
  }

  return `${order}-${itemSlug}__${sourceSlug}-${version}.${extension}`
}
