import { randomBytes } from "node:crypto"

import { PDFDocument } from "pdf-lib"
import sharp from "sharp"
import { describe, expect, it } from "vitest"

import { isAppError } from "@/lib/errors"
import {
  preparedFilename,
  slugifyFileSegment,
} from "@/lib/preparation/filenames"
import { prepareImageDerivative } from "@/lib/preparation/images"
import {
  compressPdfToTarget,
  inspectPdf,
  mergePdfs,
  splitPdf,
} from "@/lib/preparation/pdf"

async function samplePdf(pageCount: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  for (let index = 0; index < pageCount; index += 1) {
    const page = pdf.addPage([300, 400])
    page.drawText(`Synthetic page ${String(index + 1)}`, {
      x: 30,
      y: 350,
      size: 14,
    })
  }
  return pdf.save()
}

async function noisyPng(width: number, height: number): Promise<Uint8Array> {
  const raw = randomBytes(width * height * 3)
  return sharp(raw, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer()
}

async function largePdf(): Promise<Uint8Array> {
  const png = await noisyPng(900, 900)
  const pdf = await PDFDocument.create()
  const image = await pdf.embedPng(png)
  const page = pdf.addPage([600, 600])
  page.drawImage(image, { x: 0, y: 0, width: 600, height: 600 })
  return pdf.save()
}

describe("prepared filenames", () => {
  it("creates deterministic, safe, ordered filenames", () => {
    const input = {
      itemOrder: 0,
      itemTitle: "Passport bio page",
      sourceFilename: "Asha_Passport Scan (final).PDF",
      variant: "normalized" as const,
      extension: "pdf",
      version: "prep_v1",
    }
    expect(preparedFilename(input)).toBe(
      "01-passport-bio-page__asha-passport-scan-final-v1.pdf"
    )
    expect(preparedFilename(input)).toBe(preparedFilename(input))
    expect(preparedFilename(input)).not.toMatch(/[ /()]/)
  })

  it("adds page ranges and package labels without source PII", () => {
    expect(
      preparedFilename({
        itemOrder: 2,
        itemTitle: "Academic transcripts & certificates",
        sourceFilename: "scan.pdf",
        variant: "page",
        pageStart: 1,
        pageEnd: 5,
        extension: "pdf",
        version: "prep_v1",
      })
    ).toBe("03-academic-transcripts-certificates__scan-p1-5-v1.pdf")

    expect(
      preparedFilename({
        itemOrder: 2,
        itemTitle: "Bank statements",
        sourceFilename: "ignored.pdf",
        variant: "package",
        extension: "pdf",
        version: "prep_v1",
      })
    ).toBe("03-bank-statements__package-v1.pdf")
  })

  it("bounds slug lengths and handles empty input", () => {
    expect(slugifyFileSegment("   ", 20)).toBe("document")
    expect(slugifyFileSegment("A".repeat(200), 20)).toHaveLength(20)
  })
})

describe("image preparation", () => {
  it("compresses an oversized image below the byte target and bounded edge", async () => {
    const source = await noisyPng(900, 700)
    const result = await prepareImageDerivative(source, {
      maxBytes: 60 * 1024,
      maxEdgePx: 800,
      initialQuality: 78,
    })

    expect(result.mimeType).toBe("image/jpeg")
    expect(result.buffer.byteLength).toBeLessThanOrEqual(60 * 1024)
    expect(result.width).toBeLessThanOrEqual(800)
    expect(result.height).toBeLessThanOrEqual(800)
    expect(result.attempts).toBeGreaterThan(0)
  })

  it("rejects an undecodable image with a typed error", async () => {
    const error = await prepareImageDerivative(new Uint8Array([1, 2, 3]), {
      maxBytes: 1024,
      maxEdgePx: 800,
    }).then(
      () => null,
      (candidate: unknown) => candidate
    )

    expect(isAppError(error)).toBe(true)
    if (isAppError(error)) expect(error.code).toBe("UNSUPPORTED_FILE_TYPE")
  })
})

describe("PDF preparation", () => {
  it("inspects a valid PDF and reports its page count", async () => {
    const pdf = await samplePdf(3)
    await expect(inspectPdf(pdf)).resolves.toMatchObject({ pageCount: 3 })
  })

  it("splits a PDF into bounded page parts", async () => {
    const pdf = await samplePdf(5)
    const parts = await splitPdf(pdf, 2)

    expect(parts).toHaveLength(3)
    expect(parts.map((part) => [part.pageStart, part.pageEnd])).toEqual([
      [1, 2],
      [3, 4],
      [5, 5],
    ])
    for (const part of parts) {
      expect((await inspectPdf(part.buffer)).pageCount).toBe(
        part.pageEnd - part.pageStart + 1
      )
    }
  })

  it("merges multiple PDFs in source order", async () => {
    const merged = await mergePdfs([await samplePdf(2), await samplePdf(1)])
    await expect(inspectPdf(merged)).resolves.toMatchObject({ pageCount: 3 })
  })

  it("compresses an oversized PDF to a target byte budget", async () => {
    const source = await largePdf()
    const target = Math.floor(source.byteLength * 0.6)
    const result = await compressPdfToTarget(source, {
      maxBytes: target,
      maxEdgePx: 800,
    })

    expect(source.byteLength).toBeGreaterThan(target)
    expect(result.buffer.byteLength).toBeLessThanOrEqual(result.targetBytes)
    expect(result.pageCount).toBe(1)
    expect(result.targetMet).toBe(true)
    expect((await inspectPdf(result.buffer)).pageCount).toBe(1)
  })

  it("rejects corrupt and encrypted PDFs explicitly", async () => {
    const corrupt = await inspectPdf(
      new TextEncoder().encode("%PDF-1.7\nnot a real pdf\n%%EOF")
    ).then(
      () => null,
      (candidate: unknown) => candidate
    )
    expect(isAppError(corrupt)).toBe(true)
    if (isAppError(corrupt)) expect(corrupt.code).toBe("CORRUPT_PDF")

    const encrypted = await inspectPdf(
      new TextEncoder().encode(
        "%PDF-1.7\n1 0 obj\n<< /Encrypt 2 0 R >>\nendobj\n%%EOF"
      )
    ).then(
      () => null,
      (candidate: unknown) => candidate
    )
    expect(isAppError(encrypted)).toBe(true)
    if (isAppError(encrypted)) expect(encrypted.code).toBe("ENCRYPTED_PDF")
  })
})
