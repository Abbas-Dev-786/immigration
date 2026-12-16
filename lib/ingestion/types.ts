/**
 * Shared ingestion types: the normalized document representation handed to the
 * model extractor. Text pages carry `text`; scanned/image pages carry a
 * base64 JPEG that is sent to the vision model.
 */

export type PreparedPageKind = "text" | "image";

export interface PreparedPage {
  /** 1-based page number. */
  readonly page: number;
  readonly kind: PreparedPageKind;
  /** Present when `kind === "text"`. */
  readonly text?: string;
  /** Present when `kind === "image"` (base64-encoded JPEG, no data-URL prefix). */
  readonly imageJpegBase64?: string;
}

export interface PreparedDocumentInput {
  readonly documentId: string;
  readonly filename: string;
  readonly pageCount: number;
  readonly pages: readonly PreparedPage[];
  readonly totalChars: number;
}
