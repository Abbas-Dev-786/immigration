/**
 * Upload validation helpers (server-only).
 *
 * File types are detected from magic bytes — never from the filename extension.
 * SHA-256 hashes provide duplicate detection and integrity checks.
 */

import "server-only";

import { createHash } from "node:crypto";

import type { SupportedMimeType } from "@/lib/constants";
import type { ErrorCode } from "@/lib/errors";

export const FILE_EXTENSIONS = {
  pdf: "pdf",
  png: "png",
  jpeg: "jpg",
  txt: "txt",
} as const;

export type DetectedFileType = keyof typeof FILE_EXTENSIONS;

export interface DetectedFile {
  readonly type: DetectedFileType;
  readonly mimeType: SupportedMimeType;
  readonly extension: string;
}

const MIME_BY_TYPE: Record<DetectedFileType, SupportedMimeType> = {
  pdf: "application/pdf",
  png: "image/png",
  jpeg: "image/jpeg",
  txt: "text/plain",
};

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // "%PDF-"
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff] as const;

function startsWithBytes(buffer: Uint8Array, signature: readonly number[]): boolean {
  if (buffer.length < signature.length) return false;
  return signature.every((byte, index) => buffer[index] === byte);
}

function isReadableText(buffer: Uint8Array): boolean {
  if (buffer.length === 0) return false;

  let decoded: string;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return false;
  }

  if (decoded.includes("\u0000")) return false;
  return decoded.trim().length > 0;
}

/**
 * Detects a supported file type from the buffer's magic bytes.
 * Returns `null` when the content is not a supported PDF, PNG, JPEG or UTF-8 text.
 */
export function detectFileType(buffer: Uint8Array): DetectedFile | null {
  if (startsWithBytes(buffer, PDF_SIGNATURE)) {
    return { type: "pdf", mimeType: MIME_BY_TYPE.pdf, extension: FILE_EXTENSIONS.pdf };
  }
  if (startsWithBytes(buffer, PNG_SIGNATURE)) {
    return { type: "png", mimeType: MIME_BY_TYPE.png, extension: FILE_EXTENSIONS.png };
  }
  if (startsWithBytes(buffer, JPEG_SIGNATURE)) {
    return { type: "jpeg", mimeType: MIME_BY_TYPE.jpeg, extension: FILE_EXTENSIONS.jpeg };
  }
  if (isReadableText(buffer)) {
    return { type: "txt", mimeType: MIME_BY_TYPE.txt, extension: FILE_EXTENSIONS.txt };
  }
  return null;
}

export function sha256Hex(buffer: Uint8Array): string {
  return createHash("sha256").update(buffer).digest("hex");
}

/** Strips directory components and control characters from a display filename. */
export function sanitizeFilename(rawFilename: string): string {
  const withoutPath = rawFilename.split(/[\\/]/).pop() ?? "";
  const cleaned = withoutPath.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  const truncated = cleaned.slice(0, 200);
  return truncated.length > 0 ? truncated : "document";
}

/** Page count known before extraction (PDF pages are counted during ingestion). */
export function estimateInitialPageCount(type: DetectedFileType): number | null {
  return type === "pdf" ? null : 1;
}

export interface UploadLimits {
  readonly maxDocuments: number;
  readonly maxFileSizeBytes: number;
}

export interface IncomingFile {
  readonly filename: string;
  readonly size: number;
  readonly buffer: Uint8Array;
}

export interface AcceptedUpload {
  readonly filename: string;
  readonly detected: DetectedFile;
  readonly sha256: string;
  readonly byteLength: number;
  readonly buffer: Uint8Array;
}

export interface RejectedUpload {
  readonly filename: string;
  readonly code: ErrorCode;
  readonly message: string;
}

export interface UploadBatchResult {
  readonly accepted: readonly AcceptedUpload[];
  readonly rejected: readonly RejectedUpload[];
}

/**
 * Validates a batch of uploaded files against type, size and document-count
 * limits. Rejections are per-file; valid files are still accepted.
 */
export function validateUploadBatch(params: {
  readonly existingDocumentCount: number;
  readonly files: readonly IncomingFile[];
  readonly limits: UploadLimits;
}): UploadBatchResult {
  const { existingDocumentCount, files, limits } = params;
  const accepted: AcceptedUpload[] = [];
  const rejected: RejectedUpload[] = [];

  let remainingSlots = Math.max(0, limits.maxDocuments - existingDocumentCount);
  const maxSizeMb = Math.round((limits.maxFileSizeBytes / (1024 * 1024)) * 10) / 10;

  for (const file of files) {
    const filename = sanitizeFilename(file.filename);
    const byteLength = file.buffer.byteLength;

    if (file.size > limits.maxFileSizeBytes || byteLength > limits.maxFileSizeBytes) {
      rejected.push({
        filename,
        code: "FILE_TOO_LARGE",
        message: `"${filename}" exceeds the ${maxSizeMb} MB limit.`,
      });
      continue;
    }

    if (remainingSlots <= 0) {
      rejected.push({
        filename,
        code: "TOO_MANY_DOCUMENTS",
        message: `"${filename}" was not added because the case allows at most ${limits.maxDocuments} documents.`,
      });
      continue;
    }

    const detected = detectFileType(file.buffer);
    if (detected === null) {
      rejected.push({
        filename,
        code: "UNSUPPORTED_FILE_TYPE",
        message: `"${filename}" is not a supported PDF, TXT, PNG, or JPG file.`,
      });
      continue;
    }

    accepted.push({
      filename,
      detected,
      sha256: sha256Hex(file.buffer),
      byteLength,
      buffer: file.buffer,
    });
    remainingSlots -= 1;
  }

  return { accepted, rejected };
}
