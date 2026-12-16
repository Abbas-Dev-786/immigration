/**
 * Candidate match data access.
 * `listCandidatesForCase` assembles candidates with evidence, mention summaries
 * (including facts for quote rendering) and review history for the workspace.
 */

import "server-only";

import { AppError } from "@/lib/errors";
import type { TypedSupabaseClient } from "@/lib/supabase/types";
import type {
  AttributeFactRow,
  DocumentRow,
  PersonMentionRow,
  ReviewEventRow,
} from "@/lib/supabase/database.types";
import type {
  CandidateEvidenceItem,
  CandidateMentionSummary,
  CandidateWithEvidence,
} from "@/lib/types";

export async function countCandidates(
  supabase: TypedSupabaseClient,
  caseId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("candidate_matches")
    .select("id", { count: "exact", head: true })
    .eq("case_id", caseId);

  if (error) {
    throw new AppError("DB_ERROR", { message: "Could not count candidates.", cause: error });
  }
  return count ?? 0;
}

function buildMentionSummary(
  mentionId: string,
  mentionById: ReadonlyMap<string, PersonMentionRow>,
  documentNameById: ReadonlyMap<string, string>,
  factsByMention: ReadonlyMap<string, AttributeFactRow[]>,
): CandidateMentionSummary {
  const mention = mentionById.get(mentionId);
  return {
    id: mentionId,
    mentionKey: mention?.mention_key ?? "",
    displayName: mention?.display_name ?? null,
    roleInDocument: mention?.role_in_document ?? null,
    documentId: mention?.document_id ?? "",
    documentFilename:
      mention !== undefined ? (documentNameById.get(mention.document_id) ?? "") : "",
    facts: factsByMention.get(mentionId) ?? [],
  };
}

export async function listCandidatesForCase(
  client: TypedSupabaseClient,
  caseId: string,
): Promise<CandidateWithEvidence[]> {
  const { data: candidates, error: candidatesError } = await client
    .from("candidate_matches")
    .select("*")
    .eq("case_id", caseId)
    .order("ranking_score", { ascending: false });

  if (candidatesError) {
    throw new AppError("DB_ERROR", {
      message: "Could not load candidate matches.",
      cause: candidatesError,
    });
  }
  if (candidates === null || candidates.length === 0) return [];

  const candidateIds = candidates.map((candidate) => candidate.id);
  const mentionIds = [
    ...new Set(candidates.flatMap((candidate) => [candidate.mention_a_id, candidate.mention_b_id])),
  ];

  const [evidenceResult, mentionsResult, documentsResult, factsResult, eventsResult] =
    await Promise.all([
      client
        .from("match_evidence")
        .select("*")
        .in("candidate_match_id", candidateIds)
        .order("created_at", { ascending: true }),
      client.from("person_mentions").select("*").in("id", mentionIds),
      client.from("documents").select("id, filename").eq("case_id", caseId),
      client
        .from("attribute_facts")
        .select("*")
        .in("person_mention_id", mentionIds)
        .order("created_at", { ascending: true }),
      client
        .from("review_events")
        .select("*")
        .in("candidate_match_id", candidateIds)
        .order("created_at", { ascending: true }),
    ]);

  if (evidenceResult.error) {
    throw new AppError("DB_ERROR", { message: "Could not load candidate evidence.", cause: evidenceResult.error });
  }
  if (mentionsResult.error) {
    throw new AppError("DB_ERROR", { message: "Could not load candidate mentions.", cause: mentionsResult.error });
  }
  if (documentsResult.error) {
    throw new AppError("DB_ERROR", { message: "Could not load case documents.", cause: documentsResult.error });
  }
  if (factsResult.error) {
    throw new AppError("DB_ERROR", { message: "Could not load candidate facts.", cause: factsResult.error });
  }
  if (eventsResult.error) {
    throw new AppError("DB_ERROR", { message: "Could not load review history.", cause: eventsResult.error });
  }

  const mentionById = new Map((mentionsResult.data ?? []).map((mention) => [mention.id, mention] as const));
  const documentNameById = new Map(
    (documentsResult.data ?? []).map((document: Pick<DocumentRow, "id" | "filename">) => [document.id, document.filename] as const),
  );

  const factsByMention = new Map<string, AttributeFactRow[]>();
  for (const fact of factsResult.data ?? []) {
    const existing = factsByMention.get(fact.person_mention_id);
    if (existing === undefined) factsByMention.set(fact.person_mention_id, [fact]);
    else existing.push(fact);
  }

  const evidenceByCandidate = new Map<string, CandidateEvidenceItem[]>();
  for (const row of evidenceResult.data ?? []) {
    const item: CandidateEvidenceItem = {
      id: row.id,
      attributeType: row.attribute_type,
      factAId: row.fact_a_id,
      factBId: row.fact_b_id,
      comparisonStatus: row.comparison_status,
      comparisonMethod: row.comparison_method,
      details: row.details,
    };
    const existing = evidenceByCandidate.get(row.candidate_match_id);
    if (existing === undefined) evidenceByCandidate.set(row.candidate_match_id, [item]);
    else existing.push(item);
  }

  const eventsByCandidate = new Map<string, ReviewEventRow[]>();
  for (const event of eventsResult.data ?? []) {
    const existing = eventsByCandidate.get(event.candidate_match_id);
    if (existing === undefined) eventsByCandidate.set(event.candidate_match_id, [event]);
    else existing.push(event);
  }

  return candidates.map((candidate) => ({
    id: candidate.id,
    caseId: candidate.case_id,
    rankingScore: candidate.ranking_score,
    rankingBreakdown: candidate.ranking_breakdown,
    reviewLabel: candidate.review_label,
    reviewStatus: candidate.review_status,
    conflictCount: candidate.conflict_count,
    explanation: candidate.explanation,
    explanationFactIds: candidate.explanation_fact_ids,
    explanationStatus: candidate.explanation_status,
    mentionA: buildMentionSummary(candidate.mention_a_id, mentionById, documentNameById, factsByMention),
    mentionB: buildMentionSummary(candidate.mention_b_id, mentionById, documentNameById, factsByMention),
    evidence: evidenceByCandidate.get(candidate.id) ?? [],
    reviewEvents: (eventsByCandidate.get(candidate.id) ?? []).map((event) => ({
      id: event.id,
      action: event.action,
      note: event.note,
      actorEmail: event.actor_email,
      previousStatus: event.previous_status,
      newStatus: event.new_status,
      createdAt: event.created_at,
    })),
  }));
}
