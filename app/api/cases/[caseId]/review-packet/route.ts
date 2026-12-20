/**
 * GET /api/cases/[caseId]/review-packet
 * One-click ZIP containing the best available document copies plus intake,
 * QA, preparation, audit, and latest Red Team reports.
 */

import { NextResponse, type NextRequest } from "next/server"

import type { RouteParams } from "@/lib/api/route-params"
import { errorResponse } from "@/lib/api/response"
import { requireCaseOwner } from "@/lib/auth"
import { listAuditEvents } from "@/lib/data/audit"
import { listChecklistItems } from "@/lib/data/checklists"
import { listDocumentVersions } from "@/lib/data/document-versions"
import { listDocuments } from "@/lib/data/documents"
import { listIntakeAnswers, listIntakeSessions } from "@/lib/data/intakes"
import { listQaFindings } from "@/lib/data/qa"
import { listRedTeamReviews } from "@/lib/data/red-team"
import { downloadDocumentObject } from "@/lib/data/storage"
import { isAppError } from "@/lib/errors"
import { mapWithConcurrency } from "@/lib/pipeline/concurrency"
import { getPlaybook } from "@/lib/playbooks/catalog"
import {
  buildReviewPacket,
  type ReviewPacketDownloadedFile,
  type ReviewPacketWarning,
} from "@/lib/review-packet/build"
import { planReviewPacketEntries } from "@/lib/review-packet/plan"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"
export const maxDuration = 300

export async function GET(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>
): Promise<Response> {
  try {
    const { caseId } = await context.params
    const { user, supabase, caseRow } = await requireCaseOwner(caseId)

    const [
      documents,
      versions,
      checklistItems,
      qaFindings,
      audit,
      sessions,
      redTeamReviews,
    ] = await Promise.all([
      listDocuments(supabase, caseId),
      listDocumentVersions(supabase, caseId),
      listChecklistItems(supabase, caseId),
      listQaFindings(supabase, caseId),
      listAuditEvents(supabase, caseId, { id: user.id, email: user.email }),
      listIntakeSessions(supabase, caseId),
      listRedTeamReviews(supabase, caseId, 1),
    ])
    const latestSession = sessions[0] ?? null
    const answers =
      latestSession === null
        ? []
        : await listIntakeAnswers(supabase, latestSession.id)

    const plan = planReviewPacketEntries(documents, versions)
    const admin = createAdminClient()
    const settled = await mapWithConcurrency(plan, 4, (entry) =>
      downloadDocumentObject(admin, entry.storagePath)
    )

    const downloadedFiles: ReviewPacketDownloadedFile[] = []
    const warnings: ReviewPacketWarning[] = []
    for (const result of settled) {
      if (result.ok) {
        downloadedFiles.push({
          ...result.item,
          buffer: result.value,
        })
      } else {
        warnings.push({
          path: result.item.zipPath,
          filename: result.item.filename,
          code: isAppError(result.error) ? result.error.code : "STORAGE_ERROR",
        })
      }
    }

    const generatedAt = new Date().toISOString()
    const packet = buildReviewPacket({
      caseRow,
      generatedAt,
      documents,
      versions,
      checklistItems,
      qaFindings,
      audit,
      intake: {
        playbook: getPlaybook(caseRow.playbook_key, caseRow.playbook_version),
        session: latestSession,
        answers,
      },
      redTeam: redTeamReviews[0] ?? null,
      downloadedFiles,
      warnings,
    })

    const filename = `identitygraph-review-packet-${caseId.slice(0, 8)}.zip`
    return new NextResponse(Buffer.from(packet.zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Review-Packet-Files": String(packet.manifest.fileCount),
        "X-Review-Packet-Warnings": String(packet.manifest.warnings.length),
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}
