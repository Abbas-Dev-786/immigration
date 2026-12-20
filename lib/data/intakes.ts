import "server-only"

import { AppError } from "@/lib/errors"
import { generatePortalToken, hashPortalToken } from "@/lib/portal/tokens"
import type { TypedSupabaseClient } from "@/lib/supabase/types"
import type {
  IntakeAnswerInsert,
  IntakeAnswerRow,
  IntakeSessionInsert,
  IntakeSessionRow,
  IntakeSessionUpdate,
} from "@/lib/supabase/database.types"

export const DEFAULT_INTAKE_LINK_DAYS = 7

export interface CreateIntakeSessionParams {
  readonly caseId: string
  readonly playbookKey: string
  readonly playbookVersion: string
  readonly createdBy: string
  readonly now?: Date
  readonly days?: number
}

export interface CreatedIntakeSession {
  readonly session: IntakeSessionRow
  readonly token: string
  readonly path: string
}

export async function revokeActiveIntakeSessions(
  admin: TypedSupabaseClient,
  caseId: string,
  now: Date = new Date()
): Promise<void> {
  const { error } = await admin
    .from("intake_sessions")
    .update({ status: "revoked", revoked_at: now.toISOString() })
    .eq("case_id", caseId)
    .eq("status", "open")
    .is("revoked_at", null)

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not revoke previous intake links.",
      cause: error,
    })
  }
}

export async function createIntakeSession(
  admin: TypedSupabaseClient,
  params: CreateIntakeSessionParams
): Promise<CreatedIntakeSession> {
  const now = params.now ?? new Date()
  await revokeActiveIntakeSessions(admin, params.caseId, now)

  const token = generatePortalToken()
  const days = params.days ?? DEFAULT_INTAKE_LINK_DAYS
  const insert: IntakeSessionInsert = {
    case_id: params.caseId,
    playbook_key: params.playbookKey,
    playbook_version: params.playbookVersion,
    token_hash: hashPortalToken(token),
    status: "open",
    expires_at: new Date(
      now.getTime() + days * 24 * 60 * 60 * 1000
    ).toISOString(),
    created_by: params.createdBy,
  }
  const { data, error } = await admin
    .from("intake_sessions")
    .insert(insert)
    .select("*")
    .single()

  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not create the client intake link.",
      cause: error ?? undefined,
    })
  }
  return { session: data, token, path: `/intake/${token}` }
}

export async function getActiveIntakeSession(
  admin: TypedSupabaseClient,
  rawToken: string,
  now: Date = new Date()
): Promise<IntakeSessionRow | null> {
  if (!/^[A-Za-z0-9_-]{40,128}$/.test(rawToken)) return null
  const { data, error } = await admin
    .from("intake_sessions")
    .select("*")
    .eq("token_hash", hashPortalToken(rawToken))
    .maybeSingle()

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not verify the intake link.",
      cause: error,
    })
  }
  if (data === null) return null
  if (data.status !== "open" || data.revoked_at !== null) return null
  if (new Date(data.expires_at).getTime() <= now.getTime()) return null
  return data
}

export async function touchIntakeSession(
  admin: TypedSupabaseClient,
  sessionId: string,
  now: Date = new Date()
): Promise<void> {
  const { error } = await admin
    .from("intake_sessions")
    .update({ last_used_at: now.toISOString() })
    .eq("id", sessionId)
  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not update the intake session.",
      cause: error,
    })
  }
}

export async function listIntakeSessions(
  supabase: TypedSupabaseClient,
  caseId: string
): Promise<IntakeSessionRow[]> {
  const { data, error } = await supabase
    .from("intake_sessions")
    .select("*")
    .eq("case_id", caseId)
    .order("created_at", { ascending: false })

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load intake sessions.",
      cause: error,
    })
  }
  return data ?? []
}

export async function listIntakeAnswers(
  supabase: TypedSupabaseClient,
  sessionId: string
): Promise<IntakeAnswerRow[]> {
  const { data, error } = await supabase
    .from("intake_answers")
    .select("*")
    .eq("intake_session_id", sessionId)
    .order("created_at", { ascending: true })

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load intake answers.",
      cause: error,
    })
  }
  return data ?? []
}

export async function upsertIntakeAnswer(
  admin: TypedSupabaseClient,
  params: {
    readonly sessionId: string
    readonly questionKey: string
    readonly answerText: string
    readonly now?: Date
  }
): Promise<IntakeAnswerRow> {
  const now = params.now ?? new Date()
  const insert: IntakeAnswerInsert = {
    intake_session_id: params.sessionId,
    question_key: params.questionKey,
    answer_text: params.answerText,
    answered_at: now.toISOString(),
    updated_at: now.toISOString(),
  }
  const { data, error } = await admin
    .from("intake_answers")
    .upsert(insert, { onConflict: "intake_session_id,question_key" })
    .select("*")
    .single()

  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not save the intake answer.",
      cause: error ?? undefined,
    })
  }
  return data
}

export async function updateIntakeSession(
  admin: TypedSupabaseClient,
  sessionId: string,
  patch: IntakeSessionUpdate
): Promise<IntakeSessionRow> {
  const { data, error } = await admin
    .from("intake_sessions")
    .update(patch)
    .eq("id", sessionId)
    .select("*")
    .single()

  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not update the intake session.",
      cause: error ?? undefined,
    })
  }
  return data
}

export async function getIntakeSessionForPublicView(
  admin: TypedSupabaseClient,
  rawToken: string,
  now: Date = new Date()
): Promise<IntakeSessionRow | null> {
  if (!/^[A-Za-z0-9_-]{40,128}$/.test(rawToken)) return null
  const { data, error } = await admin
    .from("intake_sessions")
    .select("*")
    .eq("token_hash", hashPortalToken(rawToken))
    .maybeSingle()

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not verify the intake link.",
      cause: error,
    })
  }
  if (data === null) return null
  if (
    data.status === "revoked" ||
    data.status === "expired" ||
    data.revoked_at !== null
  ) {
    return null
  }
  if (new Date(data.expires_at).getTime() <= now.getTime()) return null
  return data
}
