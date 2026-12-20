import "server-only"

import { AppError } from "@/lib/errors"
import type { TypedSupabaseClient } from "@/lib/supabase/types"
import type { ClientInsert, ClientRow } from "@/lib/supabase/database.types"

export interface CreateClientInput {
  readonly fullName: string
  readonly email?: string | null
  readonly phone?: string | null
}

export async function getClientById(
  supabase: TypedSupabaseClient,
  clientId: string
): Promise<ClientRow | null> {
  const { data, error } = await supabase
    .from("clients")
    .select("*")
    .eq("id", clientId)
    .maybeSingle()

  if (error) {
    throw new AppError("DB_ERROR", {
      message: "Could not load the client.",
      cause: error,
    })
  }
  return data ?? null
}

export async function createClient(
  admin: TypedSupabaseClient,
  ownerId: string,
  input: CreateClientInput
): Promise<ClientRow> {
  const insert: ClientInsert = {
    owner_id: ownerId,
    full_name: input.fullName.trim(),
    email: input.email?.trim() || null,
    phone: input.phone?.trim() || null,
  }
  const { data, error } = await admin
    .from("clients")
    .insert(insert)
    .select("*")
    .single()
  if (error || data === null) {
    throw new AppError("DB_ERROR", {
      message: "Could not create the client.",
      cause: error ?? undefined,
    })
  }
  return data
}
