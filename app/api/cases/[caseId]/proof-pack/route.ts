/**
 * GET /api/cases/[caseId]/proof-pack?format=md|json — download the complete
 * source → fact → comparison → adversarial review → human decision → audit
 * chain for a case.
 *
 * The proof pack is an audit artifact, not a legal filing. Ownership is checked
 * through the request-scoped, RLS-enforced Supabase client before any data is
 * loaded.
 */

import { NextResponse, type NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse } from "@/lib/api/response"
import { requireCaseOwner } from "@/lib/auth"
import { listAuditEvents } from "@/lib/data/audit"
import { listCandidatesForCase } from "@/lib/data/candidates"
import { listCrossExaminationsForCase } from "@/lib/data/cross-examinations"
import { listDocuments } from "@/lib/data/documents"
import { listCaseMentionsWithFacts } from "@/lib/data/mentions"
import { listRuns } from "@/lib/data/runs"
import { AppError } from "@/lib/errors"
import {
  buildProofPack,
  renderProofPackMarkdown,
  type ProofPackMentionInput,
} from "@/lib/proof-pack"

export const runtime = "nodejs"

export async function GET(
  request: NextRequest,
  context: RouteParams<{ caseId: string }>
): Promise<Response> {
  try {
    const { caseId } = await context.params
    const { user, supabase, caseRow } = await requireCaseOwner(caseId)

    const format = request.nextUrl.searchParams.get("format") ?? "json"
    if (format !== "json" && format !== "md") {
      throw new AppError("VALIDATION_ERROR", {
        message: "Unsupported proof-pack format. Use `json` or `md`.",
      })
    }

    const [documents, mentionRows, candidates, crossExaminations, audit, runs] =
      await Promise.all([
        listDocuments(supabase, caseId),
        listCaseMentionsWithFacts(supabase, caseId),
        listCandidatesForCase(supabase, caseId),
        listCrossExaminationsForCase(supabase, caseId),
        listAuditEvents(supabase, caseId, { id: user.id, email: user.email }),
        listRuns(supabase, caseId),
      ])

    const mentions: ProofPackMentionInput[] = mentionRows.map((row) => ({
      mention: {
        mention_key: row.mention.mention_key,
        role_in_document: row.mention.role_in_document,
        display_name: row.mention.display_name,
      },
      facts: row.facts.map((fact) => ({
        id: fact.id,
        attribute_type: fact.attribute_type,
        raw_value: fact.raw_value,
        normalized_value: fact.normalized_value,
        source_quote: fact.source_quote,
        source_page: fact.source_page,
      })),
    }))

    const exportedAt = new Date().toISOString()
    const input = {
      caseRow,
      documents,
      mentions,
      candidates,
      crossExaminations,
      audit,
      runs,
      exportedAt,
    }
    const proofPack = buildProofPack(input)
    const filenameBase = `identitygraph-proof-pack-${caseId.slice(0, 8)}`

    if (format === "md") {
      return new NextResponse(renderProofPackMarkdown(input), {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filenameBase}.md"`,
          "Cache-Control": "no-store",
        },
      })
    }

    return new NextResponse(
      JSON.stringify({ exportedAt, ...proofPack }, null, 2),
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filenameBase}.json"`,
          "Cache-Control": "no-store",
        },
      }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
