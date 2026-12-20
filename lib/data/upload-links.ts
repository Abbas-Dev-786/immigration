import "server-only"

import { AppError } from "@/lib/errors"
import {
  DEFAULT_PORTAL_LINK_DAYS,
  generatePortalToken,
  hashPortalToken,
  isUploadLinkUsable,
  portalLinkExpiry,
} from "@/lib/portal/tokens"
import type { TypedSupabaseClient } from "@/lib/supabase/types"
import type {
  UploadLinkInsert,
  UploadLinkRow,
} from "@/lib/supabase/database.types"

export interface CreateUploadLinkParams {
  readonly caseId: string
  readonly createdBy: string
  readonly now?: Date
  readonly days?: number
}

export interface CreatedUploadLink {
  readonly link: UploadLinkRow
  readonly token: string
  readonly path: string
}

export async function revokeActiveUploadLinks(
  admin: TypedSupabaseClient,
  caseId: string,
  now: Date = new Date()
): Promise<void> {
  const { error } = await admin
    .from("upload_links")
    .update({ revoked_at: now.toISOString() })
    .eq("case_id", caseId)
    .is("revoked_at", null)

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not revoke previous upload links.",
      cause: error,
    })
  }
}

export async function createUploadLink(
  admin: TypedSupabaseClient,
  params: CreateUploadLinkParams
): Promise<CreatedUploadLink> {
  const now = params.now ?? new Date()
  await revokeActiveUploadLinks(admin, params.caseId, now)

  const token = generatePortalToken()
  const insert: UploadLinkInsert = {
    case_id: params.caseId,
    token_hash: hashPortalToken(token),
    expires_at: portalLinkExpiry(now, params.days ?? DEFAULT_PORTAL_LINK_DAYS),
    created_by: params.createdBy,
  }
  const { data, error } = await admin
    .from("upload_links")
    .insert(insert)
    .select("*")
    .single()
  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not create the client upload link.",
      cause: error ?? undefined,
    })
  }
  return { link: data, token, path: `/upload/${token}` }
}

export async function getActiveUploadLink(
  admin: TypedSupabaseClient,
  rawToken: string,
  now: Date = new Date()
): Promise<UploadLinkRow | null> {
  if (!/^[A-Za-z0-9_-]{40,128}$/.test(rawToken)) return null

  const { data, error } = await admin
    .from("upload_links")
    .select("*")
    .eq("token_hash", hashPortalToken(rawToken))
    .maybeSingle()

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not verify the upload link.",
      cause: error,
    })
  }
  if (data === null || !isUploadLinkUsable(data, now)) return null
  return data
}

export async function touchUploadLink(
  admin: TypedSupabaseClient,
  linkId: string,
  now: Date = new Date()
): Promise<void> {
  const { error } = await admin
    .from("upload_links")
    .update({ last_used_at: now.toISOString() })
    .eq("id", linkId)

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not update the upload link.",
      cause: error,
    })
  }
}
