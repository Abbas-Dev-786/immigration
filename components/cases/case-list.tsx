import Link from "next/link";
import { ArrowRightIcon, FolderOpenIcon } from "lucide-react";

import { DeleteCaseDialog } from "@/components/cases/delete-case-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CaseStatusBadge } from "@/components/workspace/state-badge";
import { formatDateTime } from "@/lib/format";
import type { CaseRow } from "@/lib/types";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface CaseListProps {
  readonly cases: readonly CaseRow[];
}

export function CaseList({ cases }: CaseListProps) {
  if (cases.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <FolderOpenIcon className="size-8 text-muted-foreground" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <p className="font-medium">No cases yet</p>
            <p className="text-sm text-muted-foreground">
              Create your first synthetic case, or load the eight-document demo packet to
              get started.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Cases">
      {cases.map((caseRow) => (
        <li key={caseRow.id}>
          <Card size="sm" className="h-full">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="text-base">
                  <Link
                    href={`/cases/${caseRow.id}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {caseRow.title}
                  </Link>
                </CardTitle>
                <CaseStatusBadge status={caseRow.status} />
              </div>
              <CardDescription className="line-clamp-2">
                {caseRow.description ?? "No description."}
              </CardDescription>
            </CardHeader>

            <CardContent className="mt-auto flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                Created {formatDateTime(caseRow.created_at)}
              </span>
              <div className="flex items-center gap-1">
                <DeleteCaseDialog
                  caseId={caseRow.id}
                  caseTitle={caseRow.title}
                  triggerVariant="icon"
                />
                <Link
                  href={`/cases/${caseRow.id}`}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  Open
                  <ArrowRightIcon aria-hidden="true" />
                </Link>
              </div>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}
