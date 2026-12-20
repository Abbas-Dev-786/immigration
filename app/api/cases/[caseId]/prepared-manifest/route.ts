/**
 * Download a traceable manifest of derived document versions.
 * GET /api/cases/[caseId]/prepared-manifest?format=md|json
 */

import { NextResponse, type NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse } from "@/lib/api/response"
import { requireCaseOwner } from "@/lib/auth"
import { listDocumentVersions } from "@/lib/data/document-versions"
import { listDocuments } from "@/lib/data/documents"
import { AppError } from "@/lib/errors"
import {
  buildPreparationManifest,
  renderPreparationManifestMarkdown,
} from "@/lib/preparation/manifest"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(
  request: NextRequest,
  context: RouteParams<{ caseId: string }>
): Promise<Response> {
  try {
    const { caseId } = await context.params
    const { supabase, caseRow } = await requireCaseOwner(caseId)
    const format = request.nextUrl.searchParams.get("format") ?? "md"
    if (format !== "md" && format !== "json") {
      throw new AppError("VALIDATION_ERROR", {
        message: "Choose format=md or format=json for the prepared manifest.",
      })
    }

    const [documents, versions] = await Promise.all([
      listDocuments(supabase, caseId),
      listDocumentVersions(supabase, caseId),
    ])
    const manifest = buildPreparationManifest({
      caseTitle: caseRow.title,
      generatedAt: new Date().toISOString(),
      documents,
      versions,
    })

    if (format === "json") {
      return new NextResponse(JSON.stringify(manifest, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="prepared-manifest-${caseId}.json"`,
          "Cache-Control": "no-store",
        },
      })
    }

    return new NextResponse(renderPreparationManifestMarkdown(manifest), {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="prepared-manifest-${caseId}.md"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}
