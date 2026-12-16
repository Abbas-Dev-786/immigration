"use client";

/**
 * Left rail of the case workspace: document list with status badges, upload
 * control and per-document actions (open via signed URL, remove before processing).
 */

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLinkIcon, FileTextIcon, Loader2Icon, Trash2Icon, UploadIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToastManager } from "@/components/ui/toast";
import { DocumentStatusBadge } from "@/components/workspace/state-badge";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { ALLOWED_UPLOAD_ACCEPT } from "@/lib/constants";
import type { DocumentRow, DocumentUploadResponse } from "@/lib/types";

export interface DocumentRailProps {
  readonly caseId: string;
  readonly documents: readonly DocumentRow[];
}

export function DocumentRail({ caseId, documents }: DocumentRailProps) {
  const router = useRouter();
  const toastManager = useToastManager();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [deletingDocumentId, setDeletingDocumentId] = useState<string | null>(null);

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
        { method: "POST", body: formData },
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
          title: `Uploaded ${result.documents.length} document${result.documents.length === 1 ? "" : "s"}`,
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
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base">Documents</CardTitle>
          <span className="text-xs text-muted-foreground">{documents.length} in case</span>
        </div>
        <CardDescription>
          Synthetic PDF, TXT, PNG, or JPG files. Each file is validated by its content,
          not its extension.
        </CardDescription>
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
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploading ? (
              <>
                <Loader2Icon className="animate-spin" aria-hidden="true" />
                Uploading…
              </>
            ) : (
              <>
                <UploadIcon aria-hidden="true" />
                Upload documents
              </>
            )}
          </Button>
        </div>

        {documents.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-4 text-center text-sm text-muted-foreground">
            No documents yet. Upload a packet or load the synthetic demo case from the
            Cases page.
          </p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Case documents">
            {documents.map((document) => {
              const isDeleting = deletingDocumentId === document.id;
              const canDelete = document.status !== "completed";
              return (
                <li
                  key={document.id}
                  className="flex flex-col gap-2 rounded-2xl border bg-card p-3"
                >
                  <div className="flex items-start gap-2">
                    <FileTextIcon
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium" title={document.filename}>
                        {document.filename}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {document.mime_type}
                        {document.page_count !== null
                          ? ` · ${document.page_count} page${document.page_count === 1 ? "" : "s"}`
                          : ""}
                      </p>
                    </div>
                    <DocumentStatusBadge status={document.status} />
                  </div>

                  {document.error_message !== null ? (
                    <p className="text-xs text-destructive" role="status">
                      {document.error_message}
                    </p>
                  ) : null}

                  <div className="flex items-center justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      render={
                        <Link
                          href={`/api/cases/${caseId}/documents/${document.id}/file`}
                          target="_blank"
                          rel="noopener noreferrer"
                        />
                      }
                    >
                      <ExternalLinkIcon aria-hidden="true" />
                      Open
                    </Button>
                    {canDelete ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isDeleting}
                        onClick={() => void handleDeleteDocument(document.id)}
                        aria-label={`Remove ${document.filename}`}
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
