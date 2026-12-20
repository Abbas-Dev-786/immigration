export interface ReuseCaseInput {
  readonly id: string
  readonly title: string
}

export interface ReuseDocumentInput {
  readonly id: string
  readonly caseId: string
  readonly filename: string
  readonly fileSha256: string
  readonly createdAt: string
}

export interface ReuseDocumentAlertItem {
  readonly documentId: string
  readonly caseId: string
  readonly caseTitle: string
  readonly filename: string
  readonly createdAt: string
}

export interface DocumentReuseAlert {
  readonly sha256: string
  readonly caseCount: number
  readonly currentDocuments: readonly ReuseDocumentAlertItem[]
  readonly otherCaseDocuments: readonly ReuseDocumentAlertItem[]
}

/**
 * Finds identical file fingerprints that appear in the current case and at
 * least one other case owned by the same workspace. This is a review prompt
 * for accidental reuse or misfiling — never a fraud determination.
 */
export function detectDocumentReuse(params: {
  readonly currentCaseId: string
  readonly cases: readonly ReuseCaseInput[]
  readonly documents: readonly ReuseDocumentInput[]
}): DocumentReuseAlert[] {
  const caseTitleById = new Map(
    params.cases.map((caseRow) => [caseRow.id, caseRow.title] as const)
  )
  const documentsByHash = new Map<string, ReuseDocumentInput[]>()
  for (const document of params.documents) {
    if (!caseTitleById.has(document.caseId)) continue
    const sha256 = document.fileSha256.trim().toLowerCase()
    if (sha256.length === 0) continue
    const existing = documentsByHash.get(sha256)
    if (existing === undefined) documentsByHash.set(sha256, [document])
    else existing.push(document)
  }

  const alerts: DocumentReuseAlert[] = []
  for (const [sha256, group] of documentsByHash) {
    const current = group.filter(
      (document) => document.caseId === params.currentCaseId
    )
    const other = group.filter(
      (document) => document.caseId !== params.currentCaseId
    )
    if (current.length === 0 || other.length === 0) continue
    const mapItem = (document: ReuseDocumentInput): ReuseDocumentAlertItem => ({
      documentId: document.id,
      caseId: document.caseId,
      caseTitle: caseTitleById.get(document.caseId) ?? "Untitled case",
      filename: document.filename,
      createdAt: document.createdAt,
    })
    const otherCaseDocuments = other
      .map(mapItem)
      .sort((a, b) =>
        a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0
      )
    alerts.push({
      sha256,
      caseCount: 1 + new Set(other.map((document) => document.caseId)).size,
      currentDocuments: current.map(mapItem),
      otherCaseDocuments,
    })
  }

  return alerts.sort(
    (a, b) =>
      b.caseCount - a.caseCount ||
      (a.currentDocuments[0]?.filename ?? "").localeCompare(
        b.currentDocuments[0]?.filename ?? ""
      )
  )
}
