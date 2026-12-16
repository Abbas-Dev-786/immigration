/**
 * GET /api/cases/[caseId]/export?format=json|md — download the case record.
 * Contains no secrets and never includes the evaluation answer key.
 */

import { NextResponse, type NextRequest } from "next/server";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse } from "@/lib/api/response";
import { requireCaseOwner } from "@/lib/auth";
import { listAuditEvents } from "@/lib/data/audit";
import { listCandidatesForCase } from "@/lib/data/candidates";
import { listDocuments } from "@/lib/data/documents";
import { listCaseMentionsWithFacts } from "@/lib/data/mentions";
import { listRuns } from "@/lib/data/runs";
import { AppError } from "@/lib/errors";
import { renderCaseMarkdown } from "@/lib/export";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: RouteParams<{ caseId: string }>,
): Promise<Response> {
  try {
    const { caseId } = await context.params;
    const { user, supabase, caseRow } = await requireCaseOwner(caseId);

    const format = request.nextUrl.searchParams.get("format") ?? "json";
    if (format !== "json" && format !== "md") {
      throw new AppError("VALIDATION_ERROR", {
        message: "Unsupported export format. Use `json` or `md`.",
      });
    }

    const [documents, mentions, candidates, runs, audit] = await Promise.all([
      listDocuments(supabase, caseId),
      listCaseMentionsWithFacts(supabase, caseId),
      listCandidatesForCase(supabase, caseId),
      listRuns(supabase, caseId),
      listAuditEvents(supabase, caseId, { id: user.id, email: user.email }),
    ]);

    const exportedAt = new Date().toISOString();
    const filenameBase = `identitygraph-case-${caseId.slice(0, 8)}`;

    if (format === "md") {
      const markdown = renderCaseMarkdown({
        caseRow,
        documents,
        mentions,
        candidates,
        audit,
        exportedAt,
      });
      return new NextResponse(markdown, {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filenameBase}.md"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const payload = {
      exportedAt,
      case: caseRow,
      documents,
      mentions: mentions.map((row) => ({ ...row.mention, facts: row.facts })),
      candidates,
      runs: runs.map((run) => ({
        id: run.id,
        mode: run.mode,
        status: run.status,
        model_id: run.model_id,
        prompt_version: run.prompt_version,
        schema_version: run.schema_version,
        normalization_version: run.normalization_version,
        ranking_version: run.ranking_version,
        concurrency_limit: run.concurrency_limit,
        duration_ms: run.duration_ms,
        created_at: run.created_at,
      })),
      audit,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filenameBase}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
