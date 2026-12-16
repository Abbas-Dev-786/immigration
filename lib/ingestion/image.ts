/**
 * Image document ingestion (PNG / JPEG) via sharp.
 * Images are auto-rotated, downscaled to a bounded edge and re-encoded as JPEG
 * so the vision payload stays within provider limits.
 */

import "server-only";

import sharp from "sharp";

import { IMAGE_MAX_EDGE_PX, JPEG_QUALITY } from "@/lib/constants";
import { AppError } from "@/lib/errors";

import type { PreparedDocumentInput } from "./types";

export interface PrepareImageParams {
  readonly documentId: string;
  readonly filename: string;
  readonly buffer: Uint8Array;
}

export async function prepareImageDocument(
  params: PrepareImageParams,
): Promise<PreparedDocumentInput> {
  let jpeg: Buffer;
  try {
    jpeg = await sharp(params.buffer, { failOn: "error" })
      .rotate()
      .resize({
        width: IMAGE_MAX_EDGE_PX,
        height: IMAGE_MAX_EDGE_PX,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: JPEG_QUALITY })
      .toBuffer();
  } catch (cause) {
    throw new AppError("UNSUPPORTED_FILE_TYPE", {
      message: `"${params.filename}" could not be decoded as an image.`,
      cause,
    });
  }

  return {
    documentId: params.documentId,
    filename: params.filename,
    pageCount: 1,
    pages: [{ page: 1, kind: "image", imageJpegBase64: jpeg.toString("base64") }],
    totalChars: 0,
  };
}
