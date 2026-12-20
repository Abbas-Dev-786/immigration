import type { ChecklistItemRow } from "@/lib/supabase/database.types"

export type ChecklistProgressItem = Pick<
  ChecklistItemRow,
  "required" | "status"
>

export interface ChecklistProgress {
  readonly total: number
  readonly requiredTotal: number
  readonly requiredApproved: number
  readonly approvedCount: number
  readonly receivedCount: number
  readonly needsReviewCount: number
  readonly missingCount: number
  readonly completionPercent: number
  readonly requiredComplete: boolean
}

export function summarizeChecklist(
  items: readonly ChecklistProgressItem[]
): ChecklistProgress {
  let requiredTotal = 0
  let requiredApproved = 0
  let approvedCount = 0
  let receivedCount = 0
  let needsReviewCount = 0
  let missingCount = 0

  for (const item of items) {
    if (item.required) requiredTotal += 1
    if (item.status === "approved") {
      approvedCount += 1
      receivedCount += 1
      if (item.required) requiredApproved += 1
    } else if (item.status === "received") {
      receivedCount += 1
    } else if (item.status === "needs_review") {
      needsReviewCount += 1
    } else {
      missingCount += 1
    }
  }

  const total = items.length
  return {
    total,
    requiredTotal,
    requiredApproved,
    approvedCount,
    receivedCount,
    needsReviewCount,
    missingCount,
    completionPercent:
      total === 0 ? 0 : Math.round((approvedCount / total) * 100),
    requiredComplete: requiredTotal > 0 && requiredApproved === requiredTotal,
  }
}
