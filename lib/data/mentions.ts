/**
 * Mentions + facts loader for a case (used by the reconciliation stage).
 */

import "server-only";

import { AppError } from "@/lib/errors";
import type { TypedSupabaseClient } from "@/lib/supabase/types";
import type { AttributeFactRow, PersonMentionRow } from "@/lib/supabase/database.types";
import type { MentionWithFacts } from "@/lib/types";

export interface MentionWithFactRows {
  readonly mention: PersonMentionRow;
  readonly facts: readonly AttributeFactRow[];
}

export async function listCaseMentionsWithFacts(
  client: TypedSupabaseClient,
  caseId: string,
): Promise<MentionWithFactRows[]> {
  const { data: documents, error: documentsError } = await client
    .from("documents")
    .select("id")
    .eq("case_id", caseId);

  if (documentsError) {
    throw new AppError("DB_ERROR", { message: "Could not load case documents.", cause: documentsError });
  }

  const documentIds = (documents ?? []).map((document) => document.id);
  if (documentIds.length === 0) return [];

  const { data: mentions, error: mentionsError } = await client
    .from("person_mentions")
    .select("*")
    .in("document_id", documentIds)
    .order("created_at", { ascending: true });

  if (mentionsError) {
    throw new AppError("DB_ERROR", { message: "Could not load person mentions.", cause: mentionsError });
  }

  if (mentions === null || mentions.length === 0) return [];

  const mentionIds = mentions.map((mention) => mention.id);
  const { data: facts, error: factsError } = await client
    .from("attribute_facts")
    .select("*")
    .in("person_mention_id", mentionIds)
    .order("created_at", { ascending: true });

  if (factsError) {
    throw new AppError("DB_ERROR", { message: "Could not load attribute facts.", cause: factsError });
  }

  const factsByMention = new Map<string, AttributeFactRow[]>();
  for (const fact of facts ?? []) {
    const existing = factsByMention.get(fact.person_mention_id);
    if (existing === undefined) {
      factsByMention.set(fact.person_mention_id, [fact]);
    } else {
      existing.push(fact);
    }
  }

  return mentions.map((mention) => ({
    mention,
    facts: factsByMention.get(mention.id) ?? [],
  }));
}


/** Adds document labels to mention rows for view models and grounded AI context. */
export function toMentionWithFacts(
  rows: readonly MentionWithFactRows[],
  documents: readonly { readonly id: string; readonly filename: string }[],
): MentionWithFacts[] {
  const documentNameById = new Map(
    documents.map((document) => [document.id, document.filename] as const),
  );
  return rows.map((row) => ({
    id: row.mention.id,
    documentId: row.mention.document_id,
    documentFilename: documentNameById.get(row.mention.document_id) ?? "",
    mentionKey: row.mention.mention_key,
    roleInDocument: row.mention.role_in_document,
    displayName: row.mention.display_name,
    extractionStatus: row.mention.extraction_status,
    facts: [...row.facts],
  }));
}
