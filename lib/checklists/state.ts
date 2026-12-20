import { AppError } from "@/lib/errors"
import type { ChecklistStatus } from "@/lib/supabase/database.types"

export type ChecklistConsultantAction = "approve" | "reopen"

export function checklistStatusAfterUpload(): ChecklistStatus {
  return "received"
}

export function checklistStatusAfterDelete(
  currentStatus: ChecklistStatus,
  remainingDocuments: number
): { readonly status: ChecklistStatus; readonly clearApproval: boolean } {
  if (remainingDocuments <= 0) {
    return { status: "missing", clearApproval: true }
  }
  if (currentStatus === "approved") {
    return { status: "approved", clearApproval: false }
  }
  return { status: "received", clearApproval: false }
}

export function checklistStatusAfterAction(
  currentStatus: ChecklistStatus,
  action: ChecklistConsultantAction,
  hasDocuments: boolean
): ChecklistStatus {
  void currentStatus
  if (action === "approve") {
    if (!hasDocuments) {
      throw new AppError("VALIDATION_ERROR", {
        message:
          "Upload at least one document before approving this checklist item.",
        details: { reason: "checklist_item_has_no_documents" },
      })
    }
    return "approved"
  }
  return hasDocuments ? "received" : "missing"
}
