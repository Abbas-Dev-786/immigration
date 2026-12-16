/**
 * Deterministic reconciliation entry point (Phase 3).
 *
 * Loads mentions + facts for a case, writes the deterministic normalized form
 * of every fact, builds candidate drafts (compare + score) and persists them
 * (upsert candidates, replace evidence, preserve review decisions).
 */

import "server-only";

import { listCaseMentionsWithFacts, type MentionWithFactRows } from "@/lib/data/mentions";
import { AppError } from "@/lib/errors";
import { normalizeFact } from "@/lib/normalization";
import type { ReconciliationSummary } from "@/lib/pipeline/summaries";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";
import type { AttributeFactRow } from "@/lib/supabase/database.types";

import { buildCandidateDrafts } from "./candidates";
import type { ComparisonMention } from "./compare";
import { createSupabaseReconciliationStore, persistReconciliation } from "./persist";

function toComparisonMention(row: MentionWithFactRows): ComparisonMention {
  return {
    id: row.mention.id,
    documentId: row.mention.document_id,
    mentionKey: row.mention.mention_key,
    facts: row.facts.map((fact) => ({
      id: fact.id,
      attributeType: fact.attribute_type,
      rawValue: fact.raw_value,
      calendarSystem: fact.calendar_system,
      identifierType: fact.identifier_type,
      relationshipRole: fact.relationship_role,
      relationshipPerson: fact.relationship_person,
      sourcePage: fact.source_page,
      sourceQuote: fact.source_quote,
      sourceLocatorStatus: fact.source_locator_status,
    })),
  };
}

async function updateFactNormalization(
  admin: AdminSupabaseClient,
  facts: readonly AttributeFactRow[],
): Promise<void> {
  for (const fact of facts) {
    const normalized = normalizeFact({
      attributeType: fact.attribute_type,
      rawValue: fact.raw_value,
      calendarSystem: fact.calendar_system,
      identifierType: fact.identifier_type,
      relationshipRole: fact.relationship_role,
      relationshipPerson: fact.relationship_person,
    });

    if (
      fact.normalized_value === normalized.normalizedValue &&
      fact.normalization_method === normalized.normalizationMethod
    ) {
      continue;
    }

    const { error } = await admin
      .from("attribute_facts")
      .update({
        normalized_value: normalized.normalizedValue,
        normalization_method: normalized.normalizationMethod,
      })
      .eq("id", fact.id);

    if (error) {
      throw new AppError("DB_ERROR", {
        message: "Could not store normalized fact values.",
        cause: error,
      });
    }
  }
}

export async function runReconciliation(
  admin: AdminSupabaseClient,
  caseId: string,
): Promise<ReconciliationSummary> {
  const mentionRows = await listCaseMentionsWithFacts(admin, caseId);
  if (mentionRows.length === 0) {
    return { candidates: 0, conflicts: 0 };
  }

  await updateFactNormalization(
    admin,
    mentionRows.flatMap((row) => [...row.facts]),
  );

  const drafts = buildCandidateDrafts(mentionRows.map(toComparisonMention));
  const store = createSupabaseReconciliationStore(admin);
  return persistReconciliation(store, { caseId, drafts });
}
