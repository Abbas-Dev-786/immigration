"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  DownloadIcon,
  ExternalLinkIcon,
  FileStackIcon,
  Loader2Icon,
  PackageIcon,
  ShieldCheckIcon,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useToastManager } from "@/components/ui/toast"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import { formatDateTime } from "@/lib/format"
import type {
  DocumentRow,
  DocumentVersionKind,
  DocumentVersionRow,
  PreparationResponse,
} from "@/lib/types"
import { cn } from "@/lib/utils"

const KIND_LABELS: Readonly<Record<DocumentVersionKind, string>> = {
  normalized: "Normalized copy",
  page: "Split pages",
  package: "Merged package",
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export interface PreparationPanelProps {
  readonly caseId: string
  readonly documents: readonly DocumentRow[]
  readonly versions: readonly DocumentVersionRow[]
}

export function PreparationPanel({
  caseId,
  documents,
  versions,
}: PreparationPanelProps) {
  const router = useRouter()
  const toastManager = useToastManager()
  const [isPreparing, setIsPreparing] = useState(false)
  const [errors, setErrors] = useState<PreparationResponse["errors"]>([])
  const documentById = useMemo(
    () =>
      new Map(documents.map((document) => [document.id, document] as const)),
    [documents]
  )
  const latestPreparedAt = useMemo(() => {
    const timestamps = versions
      .map((version) => version.created_at)
      .filter((value) => !Number.isNaN(new Date(value).getTime()))
    return timestamps.length === 0 ? null : (timestamps.sort().at(-1) ?? null)
  }, [versions])
  const packageCount = versions.filter(
    (version) => version.kind === "package"
  ).length

  async function handlePrepare() {
    if (isPreparing) return
    setIsPreparing(true)
    setErrors([])
    try {
      const result = await apiRequest<PreparationResponse>(
        `/api/cases/${caseId}/documents/prepare`,
        { method: "POST" }
      )
      setErrors(result.errors)
      if (result.errors.length > 0) {
        toastManager.add({
          title: `Prepared ${result.versionsCreated} files with ${result.errors.length} issue${result.errors.length === 1 ? "" : "s"}`,
          description:
            "Review the preparation issues below. Originals remain unchanged.",
          type: "warning",
        })
      } else {
        toastManager.add({
          title: `Prepared ${result.versionsCreated} file${result.versionsCreated === 1 ? "" : "s"}`,
          description:
            "Originals remain unchanged. Derived copies are ready for review.",
          type: "success",
        })
      }
      router.refresh()
    } catch (error) {
      toastManager.add({
        title: "Could not prepare documents",
        description:
          error instanceof ApiClientError
            ? error.message
            : "Try again in a moment.",
        type: "error",
      })
    } finally {
      setIsPreparing(false)
    }
  }

  return (
    <Card size="sm" aria-label="File preparation">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheckIcon className="size-4 text-primary" aria-hidden="true" />
          File preparation
        </CardTitle>
        <CardDescription>
          Create separate, deterministic copies with safe names and target
          sizes. Original uploads are never overwritten.
        </CardDescription>
        <CardAction>
          <span className="text-xs text-muted-foreground">
            {versions.length} {versions.length === 1 ? "version" : "versions"} ·{" "}
            {packageCount} {packageCount === 1 ? "package" : "packages"}
          </span>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-muted/30 p-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Deterministic preparation</p>
            <p className="text-xs text-muted-foreground">
              {latestPreparedAt !== null
                ? `Last prepared ${formatDateTime(latestPreparedAt)}`
                : "No prepared copies yet."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/cases/${caseId}/prepared-manifest?format=md`}
              download
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              <DownloadIcon aria-hidden="true" />
              Download manifest
            </a>
            <Button
              type="button"
              size="sm"
              disabled={isPreparing || documents.length === 0}
              aria-busy={isPreparing}
              onClick={() => void handlePrepare()}
            >
              {isPreparing ? (
                <Loader2Icon className="animate-spin" aria-hidden="true" />
              ) : (
                <FileStackIcon aria-hidden="true" />
              )}
              {isPreparing ? "Preparing files…" : "Prepare files"}
            </Button>
          </div>
        </div>

        {errors.length > 0 ? (
          <Alert variant="destructive">
            <FileStackIcon aria-hidden="true" />
            <AlertTitle>Some files could not be prepared</AlertTitle>
            <AlertDescription>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-xs">
                {errors.map((error) => (
                  <li
                    key={`${error.documentId ?? error.filename}-${error.code}`}
                  >
                    <span className="font-medium">{error.filename}:</span>{" "}
                    {error.message}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}

        {versions.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-4 text-center text-xs text-muted-foreground">
            Run preparation to create renamed, size-bounded copies and
            consolidated PDF packages.
          </p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Prepared files">
            {versions.map((version) => {
              const sourceFilename =
                version.source_document_id === null
                  ? "Package of multiple sources"
                  : (documentById.get(version.source_document_id)?.filename ??
                    "Source document removed")
              return (
                <li key={version.id} className="rounded-2xl border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium break-all">
                          {version.filename}
                        </p>
                        <Badge variant="outline">
                          {version.kind === "package" ? (
                            <PackageIcon aria-hidden="true" />
                          ) : (
                            <FileStackIcon aria-hidden="true" />
                          )}
                          {KIND_LABELS[version.kind]}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Source: {sourceFilename} · {version.page_count ?? "—"}{" "}
                        {version.page_count === 1 ? "page" : "pages"} ·{" "}
                        {formatBytes(version.size_bytes)}
                      </p>
                    </div>
                    <a
                      href={`/api/cases/${caseId}/document-versions/${version.id}/file`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${version.filename}`}
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "xs" })
                      )}
                    >
                      <ExternalLinkIcon aria-hidden="true" />
                      Open
                    </a>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <p className="text-xs text-muted-foreground">
          Derived copies are for consultant review and submission preparation.
          They are not submitted automatically and do not represent an approval
          assessment.
        </p>
      </CardContent>
    </Card>
  )
}
