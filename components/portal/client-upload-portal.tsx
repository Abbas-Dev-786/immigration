"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2Icon,
  FileTextIcon,
  Loader2Icon,
  ShieldCheckIcon,
  UploadIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { useToastManager } from "@/components/ui/toast"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import { summarizeChecklist } from "@/lib/checklists/progress"
import { ALLOWED_UPLOAD_ACCEPT } from "@/lib/constants"
import type {
  ChecklistStatus,
  DocumentStatus,
  DocumentUploadResponse,
  PortalChecklistItemView,
} from "@/lib/types"

const CHECKLIST_STATUS_LABELS: Readonly<Record<ChecklistStatus, string>> = {
  missing: "Missing",
  received: "Received",
  needs_review: "Needs review",
  approved: "Approved",
}

const CHECKLIST_STATUS_CLASSES: Readonly<Record<ChecklistStatus, string>> = {
  missing: "border-border bg-muted text-muted-foreground",
  received:
    "border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100",
  needs_review: "border-destructive/30 bg-destructive/10 text-destructive",
  approved:
    "border-emerald-300/70 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100",
}

const DOCUMENT_STATUS_LABELS: Readonly<Record<DocumentStatus, string>> = {
  queued: "Uploaded — queued for review",
  processing: "Being processed",
  completed: "Processed — awaiting consultant review",
  failed: "Needs attention",
  needs_review: "Needs consultant review",
}

export interface ClientUploadPortalProps {
  readonly token: string
  readonly caseTitle: string
  readonly clientName: string | null
  readonly items: readonly PortalChecklistItemView[]
  readonly maxFileSizeMb: number
}

export function ClientUploadPortal({
  token,
  caseTitle,
  clientName,
  items,
  maxFileSizeMb,
}: ClientUploadPortalProps) {
  const router = useRouter()
  const toastManager = useToastManager()
  const summary = useMemo(() => summarizeChecklist(items), [items])
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null)

  async function handleFilesSelected(
    itemId: string,
    input: HTMLInputElement,
    fileList: FileList | null
  ) {
    if (fileList === null || fileList.length === 0 || uploadingItemId !== null)
      return

    const formData = new FormData()
    formData.append("checklist_item_id", itemId)
    for (const file of Array.from(fileList)) {
      formData.append("files", file)
    }

    setUploadingItemId(itemId)
    try {
      const result = await apiRequest<DocumentUploadResponse>(
        `/api/upload/${encodeURIComponent(token)}/documents`,
        { method: "POST", body: formData }
      )

      if (result.rejected.length > 0) {
        toastManager.add({
          title: "Some files were not uploaded",
          description: result.rejected.map((item) => item.message).join(" "),
          type: "warning",
        })
      }
      if (result.documents.length > 0) {
        toastManager.add({
          title: `Uploaded ${result.documents.length} ${result.documents.length === 1 ? "file" : "files"}`,
          description: "Your consultant will review the upload.",
          type: "success",
        })
        router.refresh()
      }
    } catch (error) {
      toastManager.add({
        title: "Upload failed",
        description:
          error instanceof ApiClientError
            ? error.message
            : "Try again in a moment.",
        type: "error",
      })
    } finally {
      setUploadingItemId(null)
      input.value = ""
    }
  }

  return (
    <div className="min-h-svh bg-muted/25">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheckIcon
              className="size-5 text-primary"
              aria-hidden="true"
            />
            Secure document upload
          </div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Upload your documents
          </h1>
          {clientName !== null ? (
            <p className="text-sm text-muted-foreground">
              Prepared for {clientName}
            </p>
          ) : null}
          <p className="text-sm font-medium text-foreground">{caseTitle}</p>
        </header>

        <div
          role="note"
          className="rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
        >
          Use this private link only for this case and do not forward it.
          Uploading a document does not mean your application is approved,
          complete, or legally sufficient — your consultant reviews every item.
        </div>

        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-base">Document checklist</CardTitle>
            <CardDescription>
              Upload each document to the matching item. You can add another
              file to the same item later.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Progress
              value={summary.completionPercent}
              aria-label="Upload checklist completion"
              aria-valuetext={`${summary.approvedCount} of ${summary.total} checklist items approved`}
            />
            <p className="text-xs text-muted-foreground">
              {summary.approvedCount} of {summary.total} items approved ·{" "}
              {summary.receivedCount} received · {summary.missingCount} still
              missing
            </p>
          </CardContent>
        </Card>

        {items.length === 0 ? (
          <Card size="sm">
            <CardContent className="py-4 text-sm text-muted-foreground">
              Your consultant has not added checklist items yet. Check back
              after they confirm the documents needed for this case.
            </CardContent>
          </Card>
        ) : null}

        <ul className="flex flex-col gap-3" aria-label="Documents to upload">
          {items.map((item) => {
            const isUploading = uploadingItemId === item.id
            return (
              <li key={item.id}>
                <Card size="sm">
                  <CardHeader>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">{item.title}</CardTitle>
                      <Badge variant="outline">
                        {item.required ? "Required" : "Optional"}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={CHECKLIST_STATUS_CLASSES[item.status]}
                      >
                        {CHECKLIST_STATUS_LABELS[item.status]}
                      </Badge>
                    </div>
                    {item.description !== null ? (
                      <CardDescription>{item.description}</CardDescription>
                    ) : null}
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3">
                    {item.status === "approved" ? (
                      <p className="flex items-center gap-2 rounded-xl border border-emerald-300/60 bg-emerald-50 px-3 py-2 text-sm text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100">
                        <CheckCircle2Icon
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                        Approved by your consultant.
                      </p>
                    ) : null}

                    {item.documents.length > 0 ? (
                      <ul
                        className="flex flex-col gap-2"
                        aria-label={`Uploaded files for ${item.title}`}
                      >
                        {item.documents.map((document) => (
                          <li
                            key={document.id}
                            className="flex min-w-0 items-start gap-2 rounded-xl border bg-background/60 p-2.5"
                          >
                            <FileTextIcon
                              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-medium break-all">
                                {document.filename}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {DOCUMENT_STATUS_LABELS[document.status]}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        No file uploaded for this item yet.
                      </p>
                    )}

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor={`portal-upload-${item.id}`}
                        className="text-xs font-medium text-foreground"
                      >
                        Upload files for {item.title}
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          id={`portal-upload-${item.id}`}
                          type="file"
                          multiple
                          accept={ALLOWED_UPLOAD_ACCEPT}
                          disabled={isUploading}
                          aria-label={`Upload files for ${item.title}`}
                          onChange={(event) =>
                            void handleFilesSelected(
                              item.id,
                              event.currentTarget,
                              event.currentTarget.files
                            )
                          }
                          className="min-w-0 flex-1"
                        />
                        {isUploading ? (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <Loader2Icon
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                            Uploading…
                          </span>
                        ) : (
                          <UploadIcon
                            className="size-4 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </li>
            )
          })}
        </ul>

        <p className="text-xs text-muted-foreground">
          Accepted files: PDF, JPG, PNG, or TXT up to {maxFileSizeMb} MB each.
          Original files are preserved privately for your consultant.
        </p>
      </div>
    </div>
  )
}
