/**
 * Chronological case audit: `case_events` merged with `review_events`
 * (append-only review decisions, joined through the case's candidates).
 */

import "server-only";

import { AppError } from "@/lib/errors";
import type { Json, ReviewEventRow } from "@/lib/supabase/database.types";
import type { TypedSupabaseClient } from "@/lib/supabase/types";
import type { AuditEventItem } from "@/lib/types";

export interface AuditViewer {
  readonly id: string;
  readonly email: string | null;
}

function asJsonRecord(value: Json): Record<string, Json> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return value as Record<string, Json>;
}

export async function listAuditEvents(
  client: TypedSupabaseClient,
  caseId: string,
  viewer: AuditViewer,
): Promise<AuditEventItem[]> {
  const { data: caseEvents, error: caseEventsError } = await client
    .from("case_events")
    .select("*")
    .eq("case_id", caseId)
    .order("created_at", { ascending: true });

  if (caseEventsError) {
    throw new AppError("DB_ERROR", { message: "Could not load the audit trail.", cause: caseEventsError });
  }

  const { data: candidates, error: candidatesError } = await client
    .from("candidate_matches")
    .select("id")
    .eq("case_id", caseId);

  if (candidatesError) {
    throw new AppError("DB_ERROR", { message: "Could not load the audit trail.", cause: candidatesError });
  }

  const candidateIds = (candidates ?? []).map((candidate) => candidate.id);
  let reviewEvents: ReviewEventRow[] = [];

  if (candidateIds.length > 0) {
    const { data, error } = await client
      .from("review_events")
      .select("*")
      .in("candidate_match_id", candidateIds)
      .order("created_at", { ascending: true });

    if (error) {
      throw new AppError("DB_ERROR", { message: "Could not load review events.", cause: error });
    }
    reviewEvents = data ?? [];
  }

  const items: AuditEventItem[] = [];

  for (const event of caseEvents ?? []) {
    // Review decisions are represented by the authoritative `review_events`
    // rows below (actor email, note, previous/new status); their mirrored
    // `case_events` entries are skipped so the timeline shows each decision once.
    if (event.event_type.startsWith("review_")) continue;

    items.push({
      id: event.id,
      source: "case",
      eventType: event.event_type,
      actorEmail: event.actor_id !== null && event.actor_id === viewer.id ? viewer.email : null,
      payload: asJsonRecord(event.payload),
      createdAt: event.created_at,
    });
  }

  for (const event of reviewEvents) {
    items.push({
      id: event.id,
      source: "review",
      eventType: `review_${event.action}`,
      actorEmail: event.actor_email,
      payload: {
        candidateId: event.candidate_match_id,
        action: event.action,
        note: event.note,
        previousStatus: event.previous_status,
        newStatus: event.new_status,
      },
      createdAt: event.created_at,
    });
  }

  items.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  return items;
}
