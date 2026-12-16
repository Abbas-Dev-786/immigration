"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2Icon, PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToastManager } from "@/components/ui/toast";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from "@/lib/constants";
import type { CaseCreateResponse } from "@/lib/types";

export function CreateCaseDialog() {
  const router = useRouter();
  const toastManager = useToastManager();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) setErrorMessage(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) {
      setErrorMessage("Title is required.");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const trimmedDescription = description.trim();
      const result = await apiRequest<CaseCreateResponse>("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          description: trimmedDescription.length > 0 ? trimmedDescription : null,
        }),
      });
      toastManager.add({ title: "Case created", type: "success" });
      setTitle("");
      setDescription("");
      setOpen(false);
      router.push(`/cases/${result.case.id}`);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : "Could not create the case. Try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button />}>
        <PlusIcon aria-hidden="true" />
        New case
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a synthetic case</DialogTitle>
          <DialogDescription>
            Use fictional data only. This demo must never contain real client records.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="case-title">Title</Label>
            <Input
              id="case-title"
              name="title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={MAX_TITLE_LENGTH}
              placeholder="e.g. Synthetic packet — family reunification"
              autoComplete="off"
              required
              aria-invalid={errorMessage !== null || undefined}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="case-description">Description (optional)</Label>
            <Textarea
              id="case-description"
              name="description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={MAX_DESCRIPTION_LENGTH}
              placeholder="Non-sensitive notes about this synthetic packet."
            />
          </div>

          <p role="alert" aria-live="polite" className="min-h-5 text-sm text-destructive">
            {errorMessage}
          </p>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2Icon className="animate-spin" aria-hidden="true" />
                  Creating…
                </>
              ) : (
                "Create case"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
