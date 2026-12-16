"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2Icon, Trash2Icon } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useToastManager } from "@/components/ui/toast";
import { ApiClientError, apiRequest } from "@/lib/api-client";

export interface DeleteCaseDialogProps {
  readonly caseId: string;
  readonly caseTitle: string;
  /** When true (workspace page), navigate back to `/cases` after deletion. */
  readonly redirectAfterDelete?: boolean;
  /** `icon` renders a compact icon-only trigger; `button` renders a labelled button. */
  readonly triggerVariant?: "icon" | "button";
}

export function DeleteCaseDialog({
  caseId,
  caseTitle,
  redirectAfterDelete = false,
  triggerVariant = "button",
}: DeleteCaseDialogProps) {
  const router = useRouter();
  const toastManager = useToastManager();
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleDelete() {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await apiRequest<void>(`/api/cases/${caseId}`, { method: "DELETE" });
      setOpen(false);
      toastManager.add({ title: "Case deleted", type: "success" });
      if (redirectAfterDelete) {
        router.push("/cases");
      } else {
        router.refresh();
      }
    } catch (error) {
      toastManager.add({
        title: "Could not delete the case",
        description:
          error instanceof ApiClientError ? error.message : "Try again in a moment.",
        type: "error",
      });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      {triggerVariant === "icon" ? (
        <AlertDialogTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete case ${caseTitle}`}
              title="Delete case"
            />
          }
        >
          <Trash2Icon aria-hidden="true" />
        </AlertDialogTrigger>
      ) : (
        <AlertDialogTrigger
          render={
            <Button variant="outline" size="sm">
              <Trash2Icon aria-hidden="true" />
              Delete case
            </Button>
          }
        />
      )}

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this case?</AlertDialogTitle>
          <AlertDialogDescription>
            “{caseTitle}” and its documents, extracted facts, candidate links and audit
            history will be permanently removed. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => void handleDelete()}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <>
                <Loader2Icon className="animate-spin" aria-hidden="true" />
                Deleting…
              </>
            ) : (
              "Delete case"
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
