import "server-only"

import {
  checklistStatusAfterDelete,
  checklistStatusAfterUpload,
} from "@/lib/checklists/state"
import { getChecklistTemplate } from "@/lib/checklists/templates"
import { AppError } from "@/lib/errors"
import type { TypedSupabaseClient } from "@/lib/supabase/types"
import type {
  ChecklistItemInsert,
  ChecklistItemRow,
  ChecklistItemUpdate,
} from "@/lib/supabase/database.types"

export async function listChecklistItems(
  supabase: TypedSupabaseClient,
  caseId: string
): Promise<ChecklistItemRow[]> {
  const { data, error } = await supabase
    .from("checklist_items")
    .select("*")
    .eq("case_id", caseId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load the checklist.",
      cause: error,
    })
  }
  return data ?? []
}

export async function getChecklistItemById(
  supabase: TypedSupabaseClient,
  caseId: string,
  itemId: string
): Promise<ChecklistItemRow | null> {
  const { data, error } = await supabase
    .from("checklist_items")
    .select("*")
    .eq("case_id", caseId)
    .eq("id", itemId)
    .maybeSingle()

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load the checklist item.",
      cause: error,
    })
  }
  return data ?? null
}

export async function getChecklistItemByIdUnscoped(
  admin: TypedSupabaseClient,
  itemId: string
): Promise<ChecklistItemRow | null> {
  const { data, error } = await admin
    .from("checklist_items")
    .select("*")
    .eq("id", itemId)
    .maybeSingle()

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load the checklist item.",
      cause: error,
    })
  }
  return data ?? null
}

export async function insertChecklistItem(
  admin: TypedSupabaseClient,
  input: ChecklistItemInsert
): Promise<ChecklistItemRow> {
  const { data, error } = await admin
    .from("checklist_items")
    .insert(input)
    .select("*")
    .single()
  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not add the checklist item.",
      cause: error ?? undefined,
    })
  }
  return data
}

export async function insertChecklistItems(
  admin: TypedSupabaseClient,
  inputs: readonly ChecklistItemInsert[]
): Promise<ChecklistItemRow[]> {
  if (inputs.length === 0) return []
  const { data, error } = await admin
    .from("checklist_items")
    .insert(inputs.map((input) => ({ ...input })))
    .select("*")
  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not create the checklist.",
      cause: error ?? undefined,
    })
  }
  return data
}

export async function updateChecklistItem(
  admin: TypedSupabaseClient,
  itemId: string,
  patch: ChecklistItemUpdate
): Promise<ChecklistItemRow> {
  const { data, error } = await admin
    .from("checklist_items")
    .update(patch)
    .eq("id", itemId)
    .select("*")
    .single()
  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not update the checklist item.",
      cause: error ?? undefined,
    })
  }
  return data
}

export async function createChecklistFromTemplate(
  admin: TypedSupabaseClient,
  caseId: string,
  templateKey: string | null | undefined
): Promise<ChecklistItemRow[]> {
  const template = getChecklistTemplate(templateKey)
  if (template === null) return []

  return insertChecklistItems(
    admin,
    template.items.map((item, index) => ({
      case_id: caseId,
      title: item.title,
      description: item.description,
      category: item.category,
      required: item.required,
      status: "missing",
      sort_order: index,
      single_package: item.packageAsSinglePdf,
    }))
  )
}

export async function markChecklistItemReceived(
  admin: TypedSupabaseClient,
  itemId: string
): Promise<ChecklistItemRow> {
  return updateChecklistItem(admin, itemId, {
    status: checklistStatusAfterUpload(),
    approved_at: null,
  })
}

export async function countDocumentsForChecklistItem(
  admin: TypedSupabaseClient,
  itemId: string
): Promise<number> {
  const { count, error } = await admin
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("checklist_item_id", itemId)

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not check checklist documents.",
      cause: error,
    })
  }
  return count ?? 0
}

export async function recalculateChecklistItemStatus(
  admin: TypedSupabaseClient,
  itemId: string
): Promise<ChecklistItemRow | null> {
  const item = await getChecklistItemByIdUnscoped(admin, itemId)
  if (item === null) return null

  const remaining = await countDocumentsForChecklistItem(admin, itemId)
  const next = checklistStatusAfterDelete(item.status, remaining)
  const patch: ChecklistItemUpdate = { status: next.status }
  if (next.clearApproval || next.status !== "approved") {
    patch.approved_at = null
  }
  return updateChecklistItem(admin, itemId, patch)
}
