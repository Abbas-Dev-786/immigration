"use client";

/**
 * Compact case document rail: upload, friendly document metadata, status, and
 * document actions. Upload and remove behavior remain unchanged.
 */

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ExternalLinkIcon,
  FileTextIcon,
  Loader2Icon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useToastManager } from "@/components/ui/toast";
import { DocumentStatusBadge } from "@/components/workspace/state-badge";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { ALLOWED_UPLOAD_ACCEPT } from "@/lib/constants";
import type { DocumentRow, DocumentUploadResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface DocumentRailProps {
  readonly caseId: string;
  readonly documents: readonly DocumentRow[];
}

const DOCUMENT_TYPE_LABELS: Readonly<Record<string, string>> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "text/plain": "TXT",
};

function documentTypeLabel(mimeType: string): string {
  return DOCUMENT_TYPE_LABELS[mimeType] ?? mimeType;
}

function documentMetadata(document: DocumentRow): string {
  const pages =
    document.page_count === null
      ? document.status === "failed"
        ? "page count unavailable"
        : "pages pending"
      : `${document.page_count} ${document.page_count === 1 ? "page" : "pages"}`;
  return `${documentTypeLabel(document.mime_type)} · ${pages}`;
}

export function DocumentRail({ caseId, documents }: DocumentRailProps) {
  const router = useRouter();
  const toastManager = useToastManager();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [deletingDocumentId, setDeletingDocumentId] = useState<string | null>(
    null
  );

  async function handleFilesSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (fileList === null || fileList.length === 0) return;

    const formData = new FormData();
    for (const file of Array.from(fileList)) {
      formData.append("files", file);
    }

    setIsUploading(true);
    try {
      const result = await apiRequest<DocumentUploadResponse>(
        `/api/cases/${caseId}/documents`,
        { method: "POST", body: formData }
      );

      if (result.rejected.length > 0) {
        toastManager.add({
          title: "Some files were not uploaded",
          description: result.rejected.map((item) => item.message).join(" "),
          type: "warning",
        });
      }
      if (result.documents.length > 0) {
        toastManager.add({
          title: `Uploaded ${result.documents.length} document${
            result.documents.length === 1 ? "" : "s"
          }`,
          type: "success",
        });
        router.refresh();
      }
    } catch (error) {
      toastManager.add({
        title: "Upload failed",
        description:
          error instanceof ApiClientError ? error.message : "Try again in a moment.",
        type: "error",
      });
    } finally {
      setIsUploading(false);
      event.target.value = "";
    }
  }

  async function handleDeleteDocument(documentId: string) {
    setDeletingDocumentId(documentId);
    try {
      await apiRequest<void>(`/api/cases/${caseId}/documents/${documentId}`, {
        method: "DELETE",
      });
      toastManager.add({ title: "Document removed", type: "success" });
      router.refresh();
    } catch (error) {
      toastManager.add({
        title: "Could not remove document",
        description:
          error instanceof ApiClientError ? error.message : "Try again in a moment.",
        type: "error",
      });
    } finally {
      setDeletingDocumentId(null);
    }
  }

  return (
    <Card size="sm" className="h-fit">
      <CardHeader>
        <CardTitle className="text-base">Documents</CardTitle>
        <CardDescription>
          Synthetic PDF, TXT, PNG, or JPG files. Each file is validated by its
          content, not its extension.
        </CardDescription>
        <CardAction>
          <span className="text-xs text-muted-foreground">
            {documents.length} {documents.length === 1 ? "file" : "files"}
          </span>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ALLOWED_UPLOAD_ACCEPT}
            className="sr-only"
            onChange={handleFilesSelected}
            aria-label="Upload documents"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            disabled={isUploading}
            aria-busy={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploading ? (
              <>
                <Loader2Icon className="animate-spin" aria-hidden="true" />
                Uploading files…
              </>
            ) : (
              <>
                <UploadIcon aria-hidden="true" />
                Upload documents
              </>
            )}
          </Button>
          <p
            role="status"
            aria-live="polite"
            aria-label="Document upload status"
            className="sr-only"
          >
            {isUploading ? "Uploading selected files…" : "No upload in progress."}
          </p>
        </div>

        {documents.length === 0 ? (
          <Empty className="border p-4">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileTextIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle className="text-sm">No documents yet</EmptyTitle>
              <EmptyDescription className="text-xs">
                Upload a synthetic PDF, TXT, PNG, or JPG file. Files are validated
                by content, not extension.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul
            className="min-w-0 divide-y divide-border rounded-2xl border bg-background/60"
            aria-label="Case documents"
          >
            {documents.map((document) => {
              const isDeleting = deletingDocumentId === document.id;
              const canDelete = document.status !== "completed";
              return (
                <li key={document.id} className="flex min-w-0 flex-col gap-2 p-2.5">
                  <div className="flex min-w-0 items-start gap-2">
                    <span
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
                      aria-hidden="true"
                    >
                      <FileTextIcon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className="min-w-0 truncate text-sm font-medium"
                        title={document.filename}
                      >
                        {document.filename}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {documentMetadata(document)}
                      </p>
                    </div>
                    <DocumentStatusBadge status={document.status} />
                  </div>

                  {document.error_message !== null ? (
                    <p
                      role="status"
                      className="rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-xs text-foreground"
                    >
                      <span className="font-medium">Extraction issue: </span>
                      <span className="break-words [overflow-wrap:anywhere]">
                        {document.error_message}
                      </span>
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-end gap-1 border-t border-border/70 pt-2">
                    <Link
                      href={`/api/cases/${caseId}/documents/${document.id}/file`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${document.filename}`}
                      className={cn(buttonVariants({ variant: "ghost", size: "xs" }))}
                    >
                      <ExternalLinkIcon aria-hidden="true" />
                      Open
                    </Link>
                    {canDelete ? (
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={isDeleting}
                        aria-busy={isDeleting}
                        aria-label={`Remove ${document.filename}`}
                        className="text-foreground hover:bg-muted hover:text-foreground"
                        onClick={() => void handleDeleteDocument(document.id)}
                      >
                        {isDeleting ? (
                          <Loader2Icon className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Trash2Icon aria-hidden="true" />
                        )}
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
