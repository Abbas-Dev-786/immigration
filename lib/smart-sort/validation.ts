import { z } from "zod"

export interface SmartSortChecklistItem {
  readonly id: string
  readonly title: string
}

export interface SmartSortSuggestion {
  readonly checklistItemId: string | null
  readonly title: string | null
  readonly confidence: number
  readonly documentType: string
  readonly reason: string
}

export type SmartSortValidationResult =
  | { readonly valid: true; readonly suggestion: SmartSortSuggestion }
  | { readonly valid: false; readonly reason: string }

const rawSortSchema = z
  .object({
    checklist_item_id: z.string(),
    confidence: z.number(),
    document_type: z.string(),
    reason: z.string(),
  })
  .strict()

export function validateSmartSortResult(
  raw: unknown,
  checklistItems: readonly SmartSortChecklistItem[]
): SmartSortValidationResult {
  const parsed = rawSortSchema.safeParse(raw)
  if (!parsed.success) return { valid: false, reason: "schema_invalid" }
  const data = parsed.data

  if (!Number.isFinite(data.confidence) || data.confidence < 0 || data.confidence > 1) {
    return { valid: false, reason: "confidence_range" }
  }
  const documentType = data.document_type.trim().toLowerCase().slice(0, 60) || "other"
  const reason = data.reason.trim().slice(0, 300)
  if (reason.length === 0) return { valid: false, reason: "reason_empty" }

  const itemId = data.checklist_item_id.trim()
  if (itemId.length === 0) {
    return {
      valid: true,
      suggestion: {
        checklistItemId: null,
        title: null,
        confidence: Math.round(data.confidence * 100) / 100,
        documentType,
        reason,
      },
    }
  }

  const item = checklistItems.find((candidate) => candidate.id === itemId)
  if (item === undefined) return { valid: false, reason: "unknown_checklist_item" }
  return {
    valid: true,
    suggestion: {
      checklistItemId: item.id,
      title: item.title,
      confidence: Math.round(data.confidence * 100) / 100,
      documentType,
      reason,
    },
  }
}
