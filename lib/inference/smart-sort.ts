import "server-only"

import { isAppError } from "@/lib/errors"
import type { PreparedDocumentInput } from "@/lib/ingestion/types"
import {
  validateSmartSortResult,
  type SmartSortSuggestion,
} from "@/lib/smart-sort/validation"

import { chatJson } from "./fireworks"
import {
  buildDocumentSortUserContent,
  DOCUMENT_SORT_SYSTEM_PROMPT,
} from "./prompts"
import {
  DOCUMENT_SORT_JSON_SCHEMA,
  DOCUMENT_SORT_SCHEMA_VERSION,
} from "./schemas"

export interface SmartSortChecklistItemInput {
  readonly id: string
  readonly title: string
  readonly description: string | null
  readonly category: string
}

export interface SmartSortResult {
  readonly status: "valid" | "fallback"
  readonly suggestion: SmartSortSuggestion
}

function fallback(reason: string, confidence = 0): SmartSortResult {
  return {
    status: "fallback",
    suggestion: {
      checklistItemId: null,
      title: null,
      confidence,
      documentType: "other",
      reason,
    },
  }
}

export async function classifyDocumentForChecklist(params: {
  readonly prepared: PreparedDocumentInput
  readonly checklistItems: readonly SmartSortChecklistItemInput[]
}): Promise<SmartSortResult> {
  if (params.checklistItems.length === 0) {
    return fallback("No checklist items are available for this case.", 0)
  }

  const imagePages = params.prepared.pages.flatMap((page) =>
    page.kind === "image" && typeof page.imageJpegBase64 === "string"
      ? [{ page: page.page, imageJpegBase64: page.imageJpegBase64 }]
      : []
  )
  const payload = {
    filename: params.prepared.filename,
    page_count: params.prepared.pageCount,
    checklist_items: params.checklistItems.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      category: item.category,
    })),
    pages: params.prepared.pages.map((page) =>
      page.kind === "text"
        ? { page: page.page, kind: "text", text: page.text }
        : { page: page.page, kind: "image" }
    ),
  }

  try {
    const result = await chatJson({
      schemaName: DOCUMENT_SORT_SCHEMA_VERSION,
      schema: DOCUMENT_SORT_JSON_SCHEMA,
      messages: [
        { role: "system", content: DOCUMENT_SORT_SYSTEM_PROMPT },
        {
          role: "user",
          content: buildDocumentSortUserContent(payload, imagePages),
        },
      ],
      maxTokens: 512,
    })

    const validation = validateSmartSortResult(result.json, params.checklistItems)
    if (!validation.valid) {
      return fallback(
        "The automatic suggestion was not reliable. Choose a checklist item manually.",
        0
      )
    }
    return { status: "valid", suggestion: validation.suggestion }
  } catch (error) {
    const code = isAppError(error) ? error.code : "UNKNOWN"
    console.error(
      "[smart-sort] classification failed",
      JSON.stringify({ documentId: params.prepared.documentId, code })
    )
    return fallback(
      "Automatic sorting was unavailable. Choose a checklist item manually.",
      0
    )
  }
}
