import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";

import { DeleteCaseDialog } from "@/components/cases/delete-case-dialog";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { CaseWorkspace } from "@/components/workspace/case-workspace";
import { CaseStatusBadge } from "@/components/workspace/state-badge";
import { requirePageUser } from "@/lib/auth";
import { listAuditEvents } from "@/lib/data/audit";
import { listCandidatesForCase } from "@/lib/data/candidates";
import { getCaseById } from "@/lib/data/cases";
import { listDocuments } from "@/lib/data/documents";
import { listCaseMentionsWithFacts } from "@/lib/data/mentions";
import { listRuns } from "@/lib/data/runs";
import { formatDateTime } from "@/lib/format";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { MentionWithFacts } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Case workspace" };

export default async function CaseWorkspacePage({
  params,
}: {
  params: Promise<{ caseId: string }>;
}) {
  const { caseId } = await params;
  const user = await requirePageUser();

  const supabase = await createServerSupabaseClient();
  const caseRow = await getCaseById(supabase, caseId);
  if (caseRow === null) notFound();

  const [documents, mentionRows, candidates, runs, auditEvents] = await Promise.all([
    listDocuments(supabase, caseId),
    listCaseMentionsWithFacts(supabase, caseId),
    listCandidatesForCase(supabase, caseId),
    listRuns(supabase, caseId),
    listAuditEvents(supabase, caseId, { id: user.id, email: user.email }),
  ]);

  const documentNameById = new Map(
    documents.map((document) => [document.id, document.filename] as const),
  );

  const mentions: MentionWithFacts[] = mentionRows.map((row) => ({
    id: row.mention.id,
    documentId: row.mention.document_id,
    documentFilename: documentNameById.get(row.mention.document_id) ?? "",
    mentionKey: row.mention.mention_key,
    roleInDocument: row.mention.role_in_document,
    displayName: row.mention.display_name,
    extractionStatus: row.mention.extraction_status,
    facts: [...row.facts],
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <Link
            href="/cases"
            className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
            All cases
          </Link>

          <h1 className="truncate text-2xl font-semibold tracking-tight">{caseRow.title}</h1>

          {caseRow.description !== null ? (
            <p className="max-w-2xl text-sm text-muted-foreground">{caseRow.description}</p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <CaseStatusBadge status={caseRow.status} />
            <Badge variant="outline">Synthetic case</Badge>
            <span className="text-xs text-muted-foreground">
              Created {formatDateTime(caseRow.created_at)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/api/cases/${caseRow.id}/export?format=json`}
            prefetch={false}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            Export JSON
          </Link>
          <Link
            href={`/api/cases/${caseRow.id}/export?format=md`}
            prefetch={false}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            Export Markdown
          </Link>
          <DeleteCaseDialog
            caseId={caseRow.id}
            caseTitle={caseRow.title}
            redirectAfterDelete
          />
        </div>
      </div>

      <CaseWorkspace
        caseId={caseRow.id}
        documents={documents}
        mentions={mentions}
        candidates={candidates}
        runs={runs}
        auditEvents={auditEvents}
      />
    </div>
  );
}
