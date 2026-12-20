import "server-only"

import { createCanvas, DOMMatrix, ImageData, Path2D } from "@napi-rs/canvas"
import { PDFDocument } from "pdf-lib"

import { AppError, isAppError } from "@/lib/errors"

type PdfJsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs")

let pdfJsPromise: Promise<PdfJsModule> | null = null

function installCanvasGlobals(): void {
  const globalScope = globalThis as unknown as Record<string, unknown>
  globalScope.DOMMatrix ??= DOMMatrix
  globalScope.ImageData ??= ImageData
  globalScope.Path2D ??= Path2D
}

async function loadPdfJs(): Promise<PdfJsModule> {
  installCanvasGlobals()
  if (pdfJsPromise === null) {
    pdfJsPromise = import("pdfjs-dist/legacy/build/pdf.mjs")
  }
  return pdfJsPromise
}

function hasEncryptDictionary(buffer: Uint8Array): boolean {
  return /\/Encrypt\b/.test(Buffer.from(buffer).toString("latin1"))
}

export interface PdfInspection {
  readonly pageCount: number
}

export async function inspectPdf(buffer: Uint8Array): Promise<PdfInspection> {
  if (hasEncryptDictionary(buffer)) {
    throw new AppError("ENCRYPTED_PDF")
  }
  try {
    const document = await PDFDocument.load(buffer, { ignoreEncryption: false })
    const pageCount = document.getPageCount()
    if (pageCount === 0) {
      throw new AppError("CORRUPT_PDF", { message: "The PDF has no pages." })
    }
    return { pageCount }
  } catch (error) {
    if (isAppError(error)) throw error
    throw new AppError("CORRUPT_PDF", { cause: error })
  }
}

export interface PdfPart {
  readonly pageStart: number
  readonly pageEnd: number
  readonly buffer: Uint8Array
}

export async function splitPdf(
  buffer: Uint8Array,
  pagesPerPart: number
): Promise<PdfPart[]> {
  if (!Number.isInteger(pagesPerPart) || pagesPerPart < 1) {
    throw new AppError("VALIDATION_ERROR", {
      message: "PDF pages per part must be a positive integer.",
    })
  }
  await inspectPdf(buffer)
  const source = await PDFDocument.load(buffer)
  const pageCount = source.getPageCount()
  const parts: PdfPart[] = []

  for (let start = 0; start < pageCount; start += pagesPerPart) {
    const end = Math.min(pageCount, start + pagesPerPart)
    const output = await PDFDocument.create()
    const indices = Array.from(
      { length: end - start },
      (_, index) => start + index
    )
    const copied = await output.copyPages(source, indices)
    for (const page of copied) output.addPage(page)
    parts.push({
      pageStart: start + 1,
      pageEnd: end,
      buffer: new Uint8Array(await output.save()),
    })
  }
  return parts
}

export async function mergePdfs(
  inputs: readonly Uint8Array[]
): Promise<Uint8Array> {
  if (inputs.length === 0) {
    throw new AppError("VALIDATION_ERROR", {
      message: "At least one PDF is required.",
    })
  }
  const output = await PDFDocument.create()
  for (const input of inputs) {
    await inspectPdf(input)
    const source = await PDFDocument.load(input)
    const copied = await output.copyPages(source, source.getPageIndices())
    for (const page of copied) output.addPage(page)
  }
  return new Uint8Array(await output.save())
}

export interface PdfCompressionOptions {
  readonly maxBytes: number
  readonly maxEdgePx: number
  readonly initialQuality?: number
}

export interface PdfCompressionResult {
  readonly buffer: Uint8Array
  readonly pageCount: number
  readonly targetBytes: number
  readonly targetMet: boolean
  readonly attempts: number
  readonly rasterized: true
  readonly renderScale: number
  readonly quality: number
}

export async function compressPdfToTarget(
  buffer: Uint8Array,
  options: PdfCompressionOptions
): Promise<PdfCompressionResult> {
  await inspectPdf(buffer)
  const pdfjs = await loadPdfJs()
  // pdfjs may transfer the backing ArrayBuffer to its worker; copy first so
  // callers keep an intact original buffer for hashing/traceability.
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    disableFontFace: true,
  })

  try {
    const source = await loadingTask.promise
    const pageCount = source.numPages
    if (pageCount === 0) {
      throw new AppError("CORRUPT_PDF", { message: "The PDF has no pages." })
    }

    const attempts = [
      { scale: 1.5, quality: options.initialQuality ?? 72 },
      { scale: 1.25, quality: 68 },
      { scale: 1.0, quality: 60 },
      { scale: 0.85, quality: 55 },
      { scale: 0.7, quality: 50 },
      { scale: 0.55, quality: 45 },
    ]

    let best: PdfCompressionResult | null = null
    let attemptCount = 0

    for (const attempt of attempts) {
      const output = await PDFDocument.create()
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
        const page = await source.getPage(pageNumber)
        const baseViewport = page.getViewport({ scale: 1 })
        const longestEdge = Math.max(baseViewport.width, baseViewport.height)
        const edgeLimitedScale =
          longestEdge > 0 ? options.maxEdgePx / longestEdge : attempt.scale
        const scale = Math.min(attempt.scale, edgeLimitedScale)
        const viewport = page.getViewport({ scale })
        const canvas = createCanvas(
          Math.max(1, Math.ceil(viewport.width)),
          Math.max(1, Math.ceil(viewport.height))
        )
        const context = canvas.getContext("2d")
        await page.render({
          canvasContext: context as unknown as CanvasRenderingContext2D,
          canvas: canvas as unknown as HTMLCanvasElement,
          viewport,
        }).promise
        const jpeg = await canvas.encode("jpeg", attempt.quality)
        const embedded = await output.embedJpg(jpeg)
        const outputPage = output.addPage([viewport.width, viewport.height])
        outputPage.drawImage(embedded, {
          x: 0,
          y: 0,
          width: viewport.width,
          height: viewport.height,
        })
        page.cleanup()
      }

      const bytes = new Uint8Array(
        await output.save({ useObjectStreams: false })
      )
      attemptCount += 1
      const candidate: PdfCompressionResult = {
        buffer: bytes,
        pageCount,
        targetBytes: options.maxBytes,
        targetMet: bytes.byteLength <= options.maxBytes,
        attempts: attemptCount,
        rasterized: true,
        renderScale: attempt.scale,
        quality: attempt.quality,
      }
      if (
        best === null ||
        candidate.buffer.byteLength < best.buffer.byteLength
      ) {
        best = candidate
      }
      if (candidate.targetMet) return candidate
    }

    if (best === null) {
      throw new AppError("CORRUPT_PDF", {
        message: "The PDF could not be prepared.",
      })
    }
    return best
  } catch (error) {
    if (isAppError(error)) throw error
    throw new AppError("CORRUPT_PDF", { cause: error })
  } finally {
    await loadingTask.destroy().catch(() => undefined)
  }
}

export async function imageJpegToPdf(jpeg: Uint8Array): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  const image = await document.embedJpg(jpeg)
  const page = document.addPage([image.width, image.height])
  page.drawImage(image, {
    x: 0,
    y: 0,
    width: image.width,
    height: image.height,
  })
  return new Uint8Array(await document.save())
}
