import { AppError } from "@/lib/errors"
import type { QaFindingStatus } from "@/lib/supabase/database.types"

export type QaFindingAction = "resolve" | "dismiss" | "reopen"

const STATUS_BY_ACTION: Readonly<Record<QaFindingAction, QaFindingStatus>> = {
  resolve: "resolved",
  dismiss: "dismissed",
  reopen: "open",
}

export function nextQaFindingStatus(
  current: QaFindingStatus,
  action: QaFindingAction
): QaFindingStatus {
  const next = STATUS_BY_ACTION[action]
  if (next === current) {
    throw new AppError("NO_OP_TRANSITION", {
      message: "This finding is already in that review state.",
    })
  }
  return next
}
