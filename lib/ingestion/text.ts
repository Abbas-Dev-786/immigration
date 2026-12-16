/**
 * Plain-text document ingestion (UTF-8).
 */

import "server-only";

import { AppError } from "@/lib/errors";

import type { PreparedDocumentInput } from "./types";

export interface PrepareTextParams {
  readonly documentId: string;
  readonly filename: string;
  readonly buffer: Uint8Array;
}

export function prepareTextDocument(params: PrepareTextParams): PreparedDocumentInput {
  let decoded: string;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(params.buffer);
  } catch (cause) {
    throw new AppError("EMPTY_TEXT", {
      message: `"${params.filename}" is not readable UTF-8 text.`,
      cause,
    });
  }

  const text = decoded.replace(/\r\n/g, "\n").trim();
  if (text.length === 0) {
    throw new AppError("EMPTY_TEXT", {
      message: `"${params.filename}" contains no readable text.`,
    });
  }

  return {
    documentId: params.documentId,
    filename: params.filename,
    pageCount: 1,
    pages: [{ page: 1, kind: "text", text }],
    totalChars: text.length,
  };
}
