/**
 * Persists one document's validated extraction: replaces the document's prior
 * mentions/facts (delete-then-insert makes retries idempotent), marks the
 * document completed and appends a `document_completed` audit event.
 */

import "server-only";

import { appendCaseEvent } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import type { ValidatedExtraction } from "@/lib/inference/schemas";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";
import type { AttributeFactInsert, PersonMentionInsert } from "@/lib/supabase/database.types";

export interface PersistExtractionParams {
  readonly documentId: string;
  readonly caseId: string;
  readonly runId: string;
  readonly extraction: ValidatedExtraction;
  readonly pageCount: number;
  readonly modelId: string;
  readonly actorId?: string | null;
}

export interface PersistExtractionResult {
  readonly mentionCount: number;
  readonly factCount: number;
}

export async function persistExtraction(
  admin: AdminSupabaseClient,
  params: PersistExtractionParams,
): Promise<PersistExtractionResult> {
  // 1. Clear any previous extraction for this document (facts cascade).
  const { error: clearError } = await admin
    .from("person_mentions")
    .delete()
    .eq("document_id", params.documentId);

  if (clearError) {
    throw new AppError("DB_ERROR", {
      message: "Could not clear the previous extraction for this document.",
      cause: clearError,
    });
  }

  // 2. Insert mentions, then their facts.
  let factCount = 0;
  const mentionRows: PersonMentionInsert[] = params.extraction.mentions.map((mention) => ({
    document_id: params.documentId,
    mention_key: mention.mentionKey,
    role_in_document: mention.roleInDocument,
    display_name: mention.displayName,
    extraction_status: mention.extractionStatus,
  }));

  if (mentionRows.length > 0) {
    const { data: insertedMentions, error: mentionError } = await admin
      .from("person_mentions")
      .insert(mentionRows)
      .select("*");

    if (mentionError || insertedMentions === null) {
      throw new AppError("DB_ERROR", {
        message: "Could not save the extracted person mentions.",
        cause: mentionError ?? undefined,
      });
    }

    const mentionIdByKey = new Map(
      insertedMentions.map((row) => [row.mention_key, row.id] as const),
    );

    const factRows: AttributeFactInsert[] = [];
    for (const mention of params.extraction.mentions) {
      const mentionId = mentionIdByKey.get(mention.mentionKey);
      if (mentionId === undefined) continue;

      for (const fact of mention.facts) {
        factRows.push({
          person_mention_id: mentionId,
          attribute_type: fact.attributeType,
          raw_value: fact.rawValue,
          calendar_system: fact.calendarSystem,
          identifier_type: fact.identifierType,
          relationship_role: fact.relationshipRole,
          relationship_person: fact.relationshipPerson,
          source_page: fact.sourcePage,
          source_quote: fact.sourceQuote,
          source_locator_status: fact.sourceLocatorStatus,
          ambiguity_status: fact.ambiguityStatus,
          extraction_model_id: params.modelId,
        });
      }
    }

    if (factRows.length > 0) {
      const { error: factError } = await admin.from("attribute_facts").insert(factRows);
      if (factError) {
        throw new AppError("DB_ERROR", {
          message: "Could not save the extracted attribute facts.",
          cause: factError,
        });
      }
      factCount = factRows.length;
    }
  }

  // 3. Mark the document completed with the run reference and page count.
  const { error: documentError } = await admin
    .from("documents")
    .update({
      status: "completed",
      page_count: params.pageCount,
      extraction_run_id: params.runId,
      error_code: null,
      error_message: null,
    })
    .eq("id", params.documentId);

  if (documentError) {
    throw new AppError("DB_ERROR", {
      message: "Could not mark the document as completed.",
      cause: documentError,
    });
  }

  // 4. Audit trail.
  await appendCaseEvent(admin, {
    caseId: params.caseId,
    eventType: "document_completed",
    actorId: params.actorId ?? null,
    payload: {
      documentId: params.documentId,
      mentionCount: mentionRows.length,
      factCount,
    },
  });

  return { mentionCount: mentionRows.length, factCount };
}
