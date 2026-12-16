import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";

import { DeleteCaseDialog } from "@/components/cases/delete-case-dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CaseWorkspacePanel } from "@/components/workspace/case-workspace-panel";
import { CaseStatusBadge } from "@/components/workspace/state-badge";
import { requirePageUser } from "@/lib/auth";
import { getCaseById } from "@/lib/data/cases";
import { listDocuments } from "@/lib/data/documents";
import { formatCount, formatDateTime } from "@/lib/format";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Case workspace" };

export default async function CaseWorkspacePage({
  params,
}: {
  params: Promise<{ caseId: string }>;
}) {
  const { caseId } = await params;
  await requirePageUser();

  const supabase = await createServerSupabaseClient();
  const caseRow = await getCaseById(supabase, caseId);
  if (caseRow === null) notFound();

  const documents = await listDocuments(supabase, caseId);
  const queuedCount = documents.filter((doc) => doc.status === "queued").length;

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

        <DeleteCaseDialog
          caseId={caseRow.id}
          caseTitle={caseRow.title}
          redirectAfterDelete
        />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <CaseWorkspacePanel caseId={caseRow.id} documents={documents} />

        <Card className="min-h-[360px]">
          <CardHeader>
            <CardTitle className="text-base">Evidence workspace</CardTitle>
            <CardDescription>
              Run analysis from the left panel to extract identity mentions and facts with
              source provenance. Candidate links, the evidence graph and review controls
              arrive in Phases 3–4.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border p-3">
                <dt className="text-xs text-muted-foreground">Documents</dt>
                <dd className="text-lg font-semibold">
                  {formatCount(documents.length, "document")}
                </dd>
              </div>
              <div className="rounded-2xl border p-3">
                <dt className="text-xs text-muted-foreground">Queued for analysis</dt>
                <dd className="text-lg font-semibold">
                  {formatCount(queuedCount, "document")}
                </dd>
              </div>
            </dl>

            <p className="text-muted-foreground">
              Each document is processed independently with the pinned open-weight model
              via Fireworks Nexus. A failed document does not abort the rest of the case.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
