import "server-only"

import sharp from "sharp"

import { AppError } from "@/lib/errors"

export interface ImageDerivativeOptions {
  readonly maxBytes: number
  readonly maxEdgePx: number
  readonly initialQuality?: number
}

export interface ImageDerivativeResult {
  readonly buffer: Uint8Array
  readonly mimeType: "image/jpeg"
  readonly width: number
  readonly height: number
  readonly attempts: number
  readonly targetMet: boolean
  readonly quality: number
  readonly edgeLimitPx: number
}

export async function prepareImageDerivative(
  source: Uint8Array,
  options: ImageDerivativeOptions
): Promise<ImageDerivativeResult> {
  const initialQuality = options.initialQuality ?? 78
  let edge = options.maxEdgePx
  let quality = initialQuality
  let attempts = 0
  let best: ImageDerivativeResult | null = null

  for (let attempt = 0; attempt < 24; attempt += 1) {
    let encoded: { data: Buffer; info: { width: number; height: number } }
    try {
      encoded = await sharp(source, { failOn: "error" })
        .rotate()
        .resize({
          width: edge,
          height: edge,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality, progressive: true })
        .toBuffer({ resolveWithObject: true })
    } catch (cause) {
      throw new AppError("UNSUPPORTED_FILE_TYPE", {
        message:
          "The image could not be decoded. Upload a valid PNG or JPG file.",
        cause,
      })
    }

    attempts += 1
    const candidate: ImageDerivativeResult = {
      buffer: new Uint8Array(encoded.data),
      mimeType: "image/jpeg",
      width: encoded.info.width,
      height: encoded.info.height,
      attempts,
      targetMet: encoded.data.byteLength <= options.maxBytes,
      quality,
      edgeLimitPx: edge,
    }
    if (best === null || candidate.buffer.byteLength < best.buffer.byteLength) {
      best = candidate
    }
    if (candidate.targetMet) return candidate

    if (quality > 42) {
      quality = Math.max(42, quality - 10)
    } else {
      const nextEdge = Math.max(360, Math.floor(edge * 0.8))
      if (nextEdge === edge) break
      edge = nextEdge
      quality = initialQuality
    }
  }

  if (best === null) {
    throw new AppError("UNSUPPORTED_FILE_TYPE", {
      message: "The image could not be prepared.",
    })
  }
  return best
}
