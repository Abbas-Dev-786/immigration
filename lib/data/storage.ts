/**
 * Supabase Storage access for synthetic documents (private `documents` bucket).
 * Objects are stored under `<owner_id>/<case_id>/<document_id>.<ext>` so the
 * storage RLS policy matches the authenticated owner's folder.
 */

import "server-only"

import { SIGNED_URL_TTL_SECONDS, STORAGE_BUCKET } from "@/lib/constants"
import { AppError } from "@/lib/errors"
import type { AdminSupabaseClient } from "@/lib/supabase/admin"

export function documentStoragePath(
  ownerId: string,
  caseId: string,
  documentId: string,
  extension: string
): string {
  return `${ownerId}/${caseId}/${documentId}.${extension}`
}

export async function uploadDocumentObject(
  admin: AdminSupabaseClient,
  params: {
    readonly path: string
    readonly buffer: Uint8Array
    readonly contentType: string
  }
): Promise<void> {
  const { error } = await admin.storage
    .from(STORAGE_BUCKET)
    .upload(params.path, params.buffer, {
      contentType: params.contentType,
      upsert: false,
    })

  if (error) {
    throw new AppError("STORAGE_ERROR", {
      message: "Could not store the uploaded document.",
      details: { reason: error.message },
      cause: error,
    })
  }
}

export async function createSignedDocumentUrl(
  admin: AdminSupabaseClient,
  path: string,
  expiresInSeconds: number = SIGNED_URL_TTL_SECONDS
): Promise<string> {
  const { data, error } = await admin.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(path, expiresInSeconds)

  if (error || data === null) {
    throw new AppError("STORAGE_ERROR", {
      message: "Could not create a download link for the document.",
      cause: error ?? undefined,
    })
  }
  return data.signedUrl
}

export async function removeDocumentObject(
  admin: AdminSupabaseClient,
  path: string
): Promise<void> {
  const { error } = await admin.storage.from(STORAGE_BUCKET).remove([path])
  if (error) {
    throw new AppError("STORAGE_ERROR", {
      message: "Could not remove the stored document.",
      cause: error,
    })
  }
}

/** Removes every object under `<ownerId>/<caseId>/` (used when deleting a case). */
export async function removeCaseObjects(
  admin: AdminSupabaseClient,
  ownerId: string,
  caseId: string
): Promise<void> {
  await removeStoragePrefix(admin, `${ownerId}/${caseId}`)
}

/** Downloads a stored document's bytes (used by the processing pipeline). */
export async function downloadDocumentObject(
  admin: AdminSupabaseClient,
  path: string
): Promise<Uint8Array> {
  const { data, error } = await admin.storage
    .from(STORAGE_BUCKET)
    .download(path)
  if (error || data === null) {
    throw new AppError("STORAGE_ERROR", {
      message: "Could not read the stored document.",
      cause: error ?? undefined,
    })
  }
  return new Uint8Array(await data.arrayBuffer())
}

/** Uploads a reproducible derived file, replacing any prior copy at the same path. */
export async function uploadPreparedObject(
  admin: AdminSupabaseClient,
  params: {
    readonly path: string
    readonly buffer: Uint8Array
    readonly contentType: string
  }
): Promise<void> {
  const { error } = await admin.storage
    .from(STORAGE_BUCKET)
    .upload(params.path, params.buffer, {
      contentType: params.contentType,
      upsert: true,
    })

  if (error) {
    throw new AppError("STORAGE_ERROR", {
      message: "Could not store the prepared document.",
      cause: error,
    })
  }
}

interface ListedStorageEntry {
  readonly name: string
  readonly id?: string | null
}

async function listObjectsRecursively(
  admin: AdminSupabaseClient,
  prefix: string
): Promise<string[]> {
  const { data, error } = await admin.storage
    .from(STORAGE_BUCKET)
    .list(prefix, { limit: 1000 })
  if (error) {
    throw new AppError("STORAGE_ERROR", {
      message: "Could not list stored files for cleanup.",
      cause: error,
    })
  }

  const paths: string[] = []
  for (const entry of (data ?? []) as ListedStorageEntry[]) {
    const fullPath = `${prefix}/${entry.name}`
    if (entry.id === null || entry.id === undefined) {
      paths.push(...(await listObjectsRecursively(admin, fullPath)))
    } else {
      paths.push(fullPath)
    }
  }
  return paths
}

/** Removes every object below a storage folder prefix, including nested folders. */
export async function removeStoragePrefix(
  admin: AdminSupabaseClient,
  prefix: string
): Promise<void> {
  const paths = await listObjectsRecursively(admin, prefix)
  if (paths.length === 0) return
  const { error } = await admin.storage.from(STORAGE_BUCKET).remove(paths)
  if (error) {
    throw new AppError("STORAGE_ERROR", {
      message: "Could not remove stored files for cleanup.",
      cause: error,
    })
  }
}
