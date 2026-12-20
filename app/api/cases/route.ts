/**
 * Case collection endpoints.
 *   GET  /api/cases  — list the signed-in user's cases (RLS scoped)
 *   POST /api/cases  — create a case, optional client record, and checklist snapshot
 */

import type { NextRequest } from "next/server"
import { z } from "zod"

import { errorResponse, jsonResponse } from "@/lib/api/response"
import { parseJsonBody } from "@/lib/api/validation"
import { appendCaseEvent } from "@/lib/audit"
import { requireUser } from "@/lib/auth"
import { getChecklistTemplate } from "@/lib/checklists/templates"
import { getPlaybook } from "@/lib/playbooks/catalog"
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_EMAIL_LENGTH,
  MAX_TITLE_LENGTH,
} from "@/lib/constants"
import { countActiveCases, createCase, listCases } from "@/lib/data/cases"
import { createChecklistFromTemplate } from "@/lib/data/checklists"
import { createClient as createClientRecord } from "@/lib/data/clients"
import { getServerEnv } from "@/lib/env/server"
import { AppError } from "@/lib/errors"
import { createAdminClient } from "@/lib/supabase/admin"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import type {
  CaseCreateResponse,
  CaseListResponse,
  CaseRow,
  ClientRow,
} from "@/lib/types"

export const runtime = "nodejs"

const createCaseSchema = z.strictObject({
  title: z
    .string()
    .trim()
    .min(1, "Title is required.")
    .max(
      MAX_TITLE_LENGTH,
      `Title must be at most ${MAX_TITLE_LENGTH} characters.`
    ),
  description: z
    .string()
    .trim()
    .max(
      MAX_DESCRIPTION_LENGTH,
      `Description must be at most ${MAX_DESCRIPTION_LENGTH} characters.`
    )
    .optional()
    .nullable(),
  client_name: z.string().trim().min(1).max(200).optional().nullable(),
  client_email: z
    .string()
    .trim()
    .email("Enter a valid client email address.")
    .max(MAX_EMAIL_LENGTH)
    .optional()
    .nullable(),
  client_phone: z.string().trim().max(50).optional().nullable(),
  template_key: z.string().trim().max(100).optional().nullable(),
  playbook_key: z.string().trim().max(100).optional().nullable(),
})

export async function GET(): Promise<Response> {
  try {
    await requireUser()
    const supabase = await createServerSupabaseClient()
    const cases = await listCases(supabase)

    const body: CaseListResponse = { cases }
    return jsonResponse(body)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const user = await requireUser()
    const input = await parseJsonBody(request, createCaseSchema)
    const admin = createAdminClient()
    const env = getServerEnv()
    const activeCaseCount = await countActiveCases(admin, user.id)
    if (activeCaseCount >= env.MAX_ACTIVE_CASES) {
      throw new AppError("PLAN_LIMIT_REACHED", {
        message: `This workspace already has ${String(activeCaseCount)} active cases. Finish or delete an old case, or raise MAX_ACTIVE_CASES for your plan.`,
      })
    }

    const clientName = input.client_name?.trim() || null
    const clientEmail = input.client_email?.trim() || null
    const clientPhone = input.client_phone?.trim() || null
    const requestedTemplateKey = input.template_key?.trim() || null
    const requestedPlaybookKey = input.playbook_key?.trim() || null
    const playbook =
      requestedPlaybookKey !== null ? getPlaybook(requestedPlaybookKey) : null
    if (requestedPlaybookKey !== null && playbook === null) {
      throw new AppError("VALIDATION_ERROR", {
        message: "The selected starter playbook is not available.",
      })
    }
    const templateKey = playbook?.templateKey ?? requestedTemplateKey
    const playbookKey = playbook?.key ?? null
    const playbookVersion = playbook?.version ?? null

    if (clientName === null && (clientEmail !== null || clientPhone !== null)) {
      throw new AppError("VALIDATION_ERROR", {
        message: "Add a client name when supplying client contact details.",
      })
    }
    if (templateKey !== null && getChecklistTemplate(templateKey) === null) {
      throw new AppError("VALIDATION_ERROR", {
        message: "The selected checklist template is not available.",
      })
    }

    let createdClient: ClientRow | null = null
    let createdCase: CaseRow | null = null

    try {
      if (clientName !== null) {
        createdClient = await createClientRecord(admin, user.id, {
          fullName: clientName,
          email: clientEmail,
          phone: clientPhone,
        })
      }

      createdCase = await createCase(admin, user.id, {
        title: input.title,
        description: input.description ?? null,
        clientId: createdClient?.id ?? null,
        templateKey,
        playbookKey,
        playbookVersion,
      })

      if (templateKey !== null) {
        await createChecklistFromTemplate(admin, createdCase.id, templateKey)
      }

      await appendCaseEvent(admin, {
        caseId: createdCase.id,
        eventType: "case_created",
        actorId: user.id,
        payload: {
          title: createdCase.title,
          clientId: createdClient?.id ?? null,
          templateKey,
          playbookKey,
          playbookVersion,
        },
      })

      const body: CaseCreateResponse = { case: createdCase }
      return jsonResponse(body, { status: 201 })
    } catch (error) {
      // Best-effort rollback so a failed setup never leaves a half-created case.
      try {
        if (createdCase !== null) {
          await admin.from("cases").delete().eq("id", createdCase.id)
        }
        if (createdClient !== null) {
          await admin.from("clients").delete().eq("id", createdClient.id)
        }
      } catch {
        // Preserve the original setup error.
      }
      throw error
    }
  } catch (error) {
    return errorResponse(error)
  }
}
