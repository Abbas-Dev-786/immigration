/**
 * PDF ingestion via `pdfjs-dist` (legacy build).
 *
 * - Pages with extractable text become `text` pages (page boundaries kept).
 * - Pages with fewer than `SCANNED_TEXT_THRESHOLD_CHARS` characters (e.g.
 *   scanned, image-only pages) are rendered to a bounded JPEG with
 *   `@napi-rs/canvas` and become `image` pages for the vision model.
 */

import "server-only";

import { createCanvas, DOMMatrix, ImageData, Path2D } from "@napi-rs/canvas";

import {
  JPEG_QUALITY,
  PDF_RENDER_SCALE,
  SCANNED_TEXT_THRESHOLD_CHARS,
} from "@/lib/constants";
import { AppError, isAppError } from "@/lib/errors";

import type { PreparedDocumentInput, PreparedPage } from "./types";

type PdfJsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

let pdfJsPromise: Promise<PdfJsModule> | null = null;

/** pdfjs expects DOM matrix/image globals when rendering pages in Node. */
function installCanvasGlobals(): void {
  const globalScope = globalThis as unknown as Record<string, unknown>;
  globalScope.DOMMatrix ??= DOMMatrix;
  globalScope.ImageData ??= ImageData;
  globalScope.Path2D ??= Path2D;
}

async function loadPdfJs(): Promise<PdfJsModule> {
  installCanvasGlobals();
  if (pdfJsPromise === null) {
    pdfJsPromise = import("pdfjs-dist/legacy/build/pdf.mjs");
  }
  return pdfJsPromise;
}

export interface PreparePdfParams {
  readonly documentId: string;
  readonly filename: string;
  readonly buffer: Uint8Array;
  readonly maxPages: number;
}

function extractPageText(items: ReadonlyArray<unknown>): string {
  const parts: string[] = [];
  for (const item of items) {
    if (typeof item !== "object" || item === null || !("str" in item)) continue;
    const textItem = item as { str?: unknown; hasEOL?: unknown };
    if (typeof textItem.str !== "string") continue;
    parts.push(textItem.hasEOL === true ? `${textItem.str}\n` : `${textItem.str} `);
  }
  return parts
    .join("")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

export async function preparePdfDocument(
  params: PreparePdfParams,
): Promise<PreparedDocumentInput> {
  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: params.buffer,
    useSystemFonts: true,
    disableFontFace: true,
  });

  try {
    const pdfDocument = await loadingTask.promise;

    if (pdfDocument.numPages === 0) {
      throw new AppError("CORRUPT_PDF", { message: `"${params.filename}" has no pages.` });
    }
    if (pdfDocument.numPages > params.maxPages) {
      throw new AppError("TOO_MANY_PAGES", {
        message: `"${params.filename}" has ${pdfDocument.numPages} pages; the limit is ${params.maxPages}.`,
        details: { pageCount: pdfDocument.numPages, maxPages: params.maxPages },
      });
    }

    const pages: PreparedPage[] = [];

    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
      const page = await pdfDocument.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const text = extractPageText(textContent.items);

      if (text.length >= SCANNED_TEXT_THRESHOLD_CHARS) {
        pages.push({ page: pageNumber, kind: "text", text });
        page.cleanup();
        continue;
      }

      const viewport = page.getViewport({ scale: PDF_RENDER_SCALE });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const context = canvas.getContext("2d");
      await page.render({
        canvasContext: context as unknown as CanvasRenderingContext2D,
        canvas: canvas as unknown as HTMLCanvasElement,
        viewport,
      }).promise;
      const jpeg = await canvas.encode("jpeg", JPEG_QUALITY);
      pages.push({ page: pageNumber, kind: "image", imageJpegBase64: jpeg.toString("base64") });
      page.cleanup();
    }

    const totalChars = pages.reduce((sum, page) => sum + (page.text?.length ?? 0), 0);

    return {
      documentId: params.documentId,
      filename: params.filename,
      pageCount: pdfDocument.numPages,
      pages,
      totalChars,
    };
  } catch (error) {
    if (isAppError(error)) throw error;
    throw new AppError("CORRUPT_PDF", {
      message: `"${params.filename}" could not be read as a PDF.`,
      cause: error,
    });
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
}
