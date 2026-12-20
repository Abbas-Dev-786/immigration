import "server-only"

import { createHash, randomBytes } from "node:crypto"

import type { UploadLinkRow } from "@/lib/supabase/database.types"

export const PORTAL_TOKEN_BYTES = 32
export const DEFAULT_PORTAL_LINK_DAYS = 14

export function generatePortalToken(): string {
  return randomBytes(PORTAL_TOKEN_BYTES).toString("base64url")
}

export function hashPortalToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

export function portalLinkExpiry(
  now: Date = new Date(),
  days: number = DEFAULT_PORTAL_LINK_DAYS
): string {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString()
}

export function isUploadLinkUsable(
  link: Pick<UploadLinkRow, "expires_at" | "revoked_at">,
  now: Date = new Date()
): boolean {
  if (link.revoked_at !== null) return false
  return new Date(link.expires_at).getTime() > now.getTime()
}
