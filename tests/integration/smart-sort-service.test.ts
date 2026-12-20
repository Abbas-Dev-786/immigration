import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppError } from "@/lib/errors"

vi.mock("@/lib/inference/fireworks", () => ({ chatJson: vi.fn() }))

import { chatJson } from "@/lib/inference/fireworks"
import { classifyDocumentForChecklist } from "@/lib/inference/smart-sort"
import type { PreparedDocumentInput } from "@/lib/ingestion/types"

const chatJsonMock = vi.mocked(chatJson)

const prepared: PreparedDocumentInput = {
  documentId: "doc-temp",
  filename: "mixed-upload.pdf",
  pageCount: 1,
  totalChars: 80,
  pages: [{ page: 1, kind: "text", text: "PASSPORT\nSurname: RAHIMI\nGiven names: MARYAM\nPassport number: P1234567" }],
}

const items = [
  { id: "item-passport", title: "Passport bio page", description: "Passport identity page", category: "identity" },
  { id: "item-bank", title: "Bank statements", description: "Recent bank statements", category: "finance" },
]

beforeEach(() => {
  vi.clearAllMocks()
})

describe("classifyDocumentForChecklist", () => {
  it("returns a validated checklist suggestion", async () => {
    chatJsonMock.mockResolvedValue({
      json: {
        checklist_item_id: "item-passport",
        confidence: 0.96,
        document_type: "passport",
        reason: "The page contains passport identity fields and a passport number.",
      },
      rawContent: "{}",
      finishReason: "stop",
      usage: null,
      providerRequestId: "req-1",
      durationMs: 20,
      attempts: 1,
    })

    const result = await classifyDocumentForChecklist({ prepared, checklistItems: items })

    expect(result).toEqual({
      status: "valid",
      suggestion: {
        checklistItemId: "item-passport",
        title: "Passport bio page",
        confidence: 0.96,
        documentType: "passport",
        reason: "The page contains passport identity fields and a passport number.",
      },
    })
    expect(chatJsonMock).toHaveBeenCalledWith(
      expect.objectContaining({ schemaName: "document_sort_schema_v1" })
    )
    const request = chatJsonMock.mock.calls[0]?.[0]
    expect(JSON.stringify(request?.messages)).toContain("item-passport")
    expect(JSON.stringify(request?.messages)).not.toContain("password")
  })

  it("sends scanned pages as image parts instead of embedding base64 in JSON text", async () => {
    chatJsonMock.mockResolvedValue({
      json: {
        checklist_item_id: "item-passport",
        confidence: 0.91,
        document_type: "passport",
        reason: "The scanned page shows a passport identity page.",
      },
      rawContent: "{}",
      finishReason: "stop",
      usage: null,
      providerRequestId: "req-image",
      durationMs: 25,
      attempts: 1,
    })

    await classifyDocumentForChecklist({
      prepared: {
        documentId: "doc-scan",
        filename: "scan.png",
        pageCount: 1,
        totalChars: 0,
        pages: [{ page: 1, kind: "image", imageJpegBase64: "YWJj" }],
      },
      checklistItems: items,
    })

    const messages = chatJsonMock.mock.calls[0]?.[0]?.messages ?? []
    const userMessage = messages.find((message) => message.role === "user")
    expect(Array.isArray(userMessage?.content)).toBe(true)
    const parts = userMessage?.content as unknown as readonly Record<string, unknown>[]
    expect(parts).toContainEqual({
      type: "image_url",
      image_url: { url: "data:image/jpeg;base64,YWJj" },
    })
    expect(JSON.stringify(parts)).not.toContain("image_jpeg_base64")
  })

  it("falls back safely on unknown item ids or model failures", async () => {
    chatJsonMock.mockResolvedValueOnce({
      json: {
        checklist_item_id: "invented",
        confidence: 0.9,
        document_type: "passport",
        reason: "Passport.",
      },
      rawContent: "{}",
      finishReason: "stop",
      usage: null,
      providerRequestId: null,
      durationMs: 10,
      attempts: 1,
    })
    const unknown = await classifyDocumentForChecklist({ prepared, checklistItems: items })
    expect(unknown.status).toBe("fallback")
    expect(unknown.suggestion.checklistItemId).toBeNull()

    chatJsonMock.mockRejectedValueOnce(new AppError("MODEL_TIMEOUT"))
    const failed = await classifyDocumentForChecklist({ prepared, checklistItems: items })
    expect(failed.status).toBe("fallback")
    expect(failed.suggestion.checklistItemId).toBeNull()
    expect(failed.suggestion.confidence).toBe(0)
  })
})
