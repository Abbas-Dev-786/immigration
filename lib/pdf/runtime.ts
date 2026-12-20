/**
 * Shared PDF.js runtime for Node route handlers.
 *
 * `pdfjs-dist` runs in "fake worker" mode on Node and normally dynamically
 * imports `./pdf.worker.mjs` relative to its own module. Vercel's file tracer
 * cannot see that computed import, so the deployed function is missing the
 * worker and every PDF fails with `Setting up fake worker failed`.
 *
 * Importing the worker explicitly both loads it into the same thread (which
 * sets `globalThis.pdfjsWorker`) and makes the dependency statically traceable
 * by Next.js/webpack and Vercel's output file tracer.
 */

import "server-only";

import { DOMMatrix, ImageData, Path2D } from "@napi-rs/canvas";

type PdfJsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

let pdfJsPromise: Promise<PdfJsModule> | null = null;

/** pdfjs expects DOM matrix/image globals when rendering pages in Node. */
function installCanvasGlobals(): void {
  const globalScope = globalThis as unknown as Record<string, unknown>;
  globalScope.DOMMatrix ??= DOMMatrix;
  globalScope.ImageData ??= ImageData;
  globalScope.Path2D ??= Path2D;
}

export async function loadPdfJs(): Promise<PdfJsModule> {
  installCanvasGlobals();
  if (pdfJsPromise === null) {
    pdfJsPromise = Promise.all([
      import("pdfjs-dist/legacy/build/pdf.mjs"),
      import("pdfjs-dist/legacy/build/pdf.worker.mjs"),
    ]).then(([pdfjs]) => pdfjs);
  }
  return pdfJsPromise;
}
