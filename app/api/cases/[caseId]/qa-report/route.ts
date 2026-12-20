/** Download a source-linked packet QA report. GET ?format=md|json */

import { NextResponse, type NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse } from "@/lib/api/response"
import { requireCaseOwner } from "@/lib/auth"
import { listChecklistItems } from "@/lib/data/checklists"
import { listDocuments } from "@/lib/data/documents"
import { listQaFindings } from "@/lib/data/qa"
import { AppError } from "@/lib/errors"
import { buildQaReport, renderQaReportMarkdown } from "@/lib/qa/report"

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
        message: "Choose format=md or format=json for the QA report.",
      })
    }

    const [findings, documents, checklistItems] = await Promise.all([
      listQaFindings(supabase, caseId),
      listDocuments(supabase, caseId),
      listChecklistItems(supabase, caseId),
    ])
    const report = buildQaReport({
      caseTitle: caseRow.title,
      generatedAt: new Date().toISOString(),
      findings,
      documents,
      checklistItems,
    })

    if (format === "json") {
      return new NextResponse(JSON.stringify(report, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="qa-report-${caseId}.json"`,
          "Cache-Control": "no-store",
        },
      })
    }

    return new NextResponse(renderQaReportMarkdown(report), {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="qa-report-${caseId}.md"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}
