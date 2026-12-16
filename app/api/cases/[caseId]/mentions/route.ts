/**
 * GET /api/cases/[caseId]/mentions — extracted person mentions with their facts
 * and source document labels (RLS scoped; read-only).
 */

import type { NextRequest } from "next/server";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse, jsonResponse } from "@/lib/api/response";
import { requireCaseOwner } from "@/lib/auth";
import { listDocuments } from "@/lib/data/documents";
import { AppError } from "@/lib/errors";
import type { AttributeFactRow, MentionsResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: RouteParams<{ caseId: string }>,
): Promise<Response> {
  try {
    const { caseId } = await context.params;
    const { supabase } = await requireCaseOwner(caseId);

    const documents = await listDocuments(supabase, caseId);
    if (documents.length === 0) {
      const empty: MentionsResponse = { mentions: [] };
      return jsonResponse(empty);
    }

    const documentById = new Map(documents.map((document) => [document.id, document] as const));
    const documentIds = documents.map((document) => document.id);

    const { data: mentions, error: mentionsError } = await supabase
      .from("person_mentions")
      .select("*")
      .in("document_id", documentIds)
      .order("created_at", { ascending: true });

    if (mentionsError) {
      throw new AppError("DB_ERROR", {
        message: "Could not load person mentions.",
        cause: mentionsError,
      });
    }

    if (mentions === null || mentions.length === 0) {
      const empty: MentionsResponse = { mentions: [] };
      return jsonResponse(empty);
    }

    const mentionIds = mentions.map((mention) => mention.id);
    const { data: facts, error: factsError } = await supabase
      .from("attribute_facts")
      .select("*")
      .in("person_mention_id", mentionIds)
      .order("created_at", { ascending: true });

    if (factsError) {
      throw new AppError("DB_ERROR", {
        message: "Could not load attribute facts.",
        cause: factsError,
      });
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

    const body: MentionsResponse = {
      mentions: mentions.map((mention) => ({
        id: mention.id,
        documentId: mention.document_id,
        documentFilename: documentById.get(mention.document_id)?.filename ?? "",
        mentionKey: mention.mention_key,
        roleInDocument: mention.role_in_document,
        displayName: mention.display_name,
        extractionStatus: mention.extraction_status,
        facts: factsByMention.get(mention.id) ?? [],
      })),
    };

    return jsonResponse(body);
  } catch (error) {
    return errorResponse(error);
  }
}
