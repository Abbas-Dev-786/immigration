"use client"

import Link from "next/link"
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  FilesIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { DocumentReuseAlert } from "@/lib/document-reuse/detect"
import { formatDateTime } from "@/lib/format"

export interface DocumentReusePanelProps {
  readonly alerts: readonly DocumentReuseAlert[]
}

export function DocumentReusePanel({ alerts }: DocumentReusePanelProps) {
  return (
    <Card size="sm" aria-label="Document reuse alerts">
      <CardHeader>
        <CardTitle
          role="heading"
          aria-level={2}
          className="flex items-center gap-2 text-base"
        >
          <FilesIcon className="size-4 text-primary" aria-hidden="true" />
          Document reuse alerts
        </CardTitle>
        <CardDescription>
          Compares SHA-256 file fingerprints across your own cases to catch
          accidentally reused or misfiled uploads. This is a review alert, not
          a fraud determination.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {alerts.length === 0 ? (
          <p className="flex items-start gap-2.5 rounded-2xl border bg-muted/20 p-3 text-xs leading-relaxed text-muted-foreground">
            <CheckCircle2Icon
              className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            No identical document fingerprints were found in another of your
            cases.
          </p>
        ) : (
          <ul className="flex flex-col gap-3" aria-label="Cross-case reuse alerts">
            {alerts.map((alert) => (
              <li
                key={alert.sha256}
                className="rounded-2xl border border-amber-300/70 bg-amber-50/60 p-3 dark:border-amber-500/30 dark:bg-amber-950/20"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangleIcon
                      className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-semibold">
                        Same file fingerprint appears in {alert.caseCount} cases
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Confirm whether this is intentional document reuse or a
                        file assigned to the wrong case.
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" title={alert.sha256}>
                    SHA-256 {alert.sha256.slice(0, 12)}…
                  </Badge>
                </div>

                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border bg-background/70 p-2.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      This case
                    </p>
                    <ul className="mt-1.5 flex flex-col gap-1 text-sm">
                      {alert.currentDocuments.map((document) => (
                        <li key={document.documentId} className="break-words">
                          {document.filename}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border bg-background/70 p-2.5">
                    <p className="text-xs font-medium text-muted-foreground">
                      Other cases in this workspace
                    </p>
                    <ul className="mt-1.5 flex flex-col gap-2 text-sm">
                      {alert.otherCaseDocuments.map((document) => (
                        <li key={document.documentId} className="min-w-0">
                          <Link
                            href={`/cases/${document.caseId}`}
                            className="inline-flex max-w-full items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                          >
                            <span className="truncate">
                              {document.caseTitle}
                            </span>
                            <ExternalLinkIcon
                              className="size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                          </Link>
                          <p className="text-xs break-words text-muted-foreground">
                            {document.filename} · uploaded{" "}
                            {formatDateTime(document.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
