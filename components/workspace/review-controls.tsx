"use client";

/**
 * Human review controls: Accept / Reject / Defer (+ Reopen) with an optional
 * note. Every decision is appended to the audit trail on the server.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, Clock3Icon, Loader2Icon, RotateCcwIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToastManager } from "@/components/ui/toast";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { getReviewActionLabel } from "@/lib/labels";
import type { ReviewAction, ReviewActionResponse, ReviewStatus } from "@/lib/types";

const TARGET_STATUS_BY_ACTION: Readonly<Record<ReviewAction, ReviewStatus>> = {
  accepted: "accepted_by_reviewer",
  rejected: "rejected_by_reviewer",
  deferred: "deferred",
  reopened: "needs_review",
};

export interface ReviewControlsProps {
  readonly candidateId: string;
  readonly reviewStatus: ReviewStatus;
  readonly onDecisionRecorded?: (status: ReviewStatus) => void;
}

export function ReviewControls({
  candidateId,
  reviewStatus,
  onDecisionRecorded,
}: ReviewControlsProps) {
  const router = useRouter();
  const toastManager = useToastManager();
  const [note, setNote] = useState("");
  const [pendingAction, setPendingAction] = useState<ReviewAction | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function submit(action: ReviewAction) {
    if (pendingAction !== null) return;
    setPendingAction(action);
    setErrorMessage(null);
    try {
      const trimmedNote = note.trim();
      await apiRequest<ReviewActionResponse>(`/api/candidates/${candidateId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: trimmedNote.length > 0 ? trimmedNote : null }),
      });
      toastManager.add({
        title: `Decision recorded: ${getReviewActionLabel(action)}`,
        type: "success",
      });
      onDecisionRecorded?.(TARGET_STATUS_BY_ACTION[action]);
      setNote("");
      router.refresh();
    } catch (error) {
      const message =
        error instanceof ApiClientError ? error.message : "Could not record the decision.";
      setErrorMessage(message);
      toastManager.add({
        title: "Could not record the decision",
        description: message,
        type: "error",
      });
    } finally {
      setPendingAction(null);
    }
  }

  const isPending = pendingAction !== null;
  const canAccept = reviewStatus !== TARGET_STATUS_BY_ACTION.accepted;
  const canReject = reviewStatus !== TARGET_STATUS_BY_ACTION.rejected;
  const canDefer = reviewStatus !== TARGET_STATUS_BY_ACTION.deferred;

  return (
    <section className="flex flex-col gap-3" aria-label="Review decision">
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`review-note-${candidateId}`}
          className="text-xs font-medium text-muted-foreground"
        >
          Reviewer note (optional)
        </label>
        <Textarea
          id={`review-note-${candidateId}`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={1000}
          placeholder="Why are you accepting, rejecting or deferring this candidate link?"
          disabled={isPending}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={isPending || !canAccept}
          onClick={() => void submit("accepted")}
        >
          {pendingAction === "accepted" ? (
            <Loader2Icon className="animate-spin" aria-hidden="true" />
          ) : (
            <CheckIcon aria-hidden="true" />
          )}
          Accept
        </Button>
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={isPending || !canReject}
          onClick={() => void submit("rejected")}
        >
          {pendingAction === "rejected" ? (
            <Loader2Icon className="animate-spin" aria-hidden="true" />
          ) : (
            <XIcon aria-hidden="true" />
          )}
          Reject
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending || !canDefer}
          onClick={() => void submit("deferred")}
        >
          {pendingAction === "deferred" ? (
            <Loader2Icon className="animate-spin" aria-hidden="true" />
          ) : (
            <Clock3Icon aria-hidden="true" />
          )}
          Defer
        </Button>
        {reviewStatus !== "needs_review" ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={isPending}
            onClick={() => void submit("reopened")}
          >
            {pendingAction === "reopened" ? (
              <Loader2Icon className="animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcwIcon aria-hidden="true" />
            )}
            Reopen
          </Button>
        ) : null}
      </div>

      {errorMessage !== null ? (
        <p role="alert" className="text-xs text-destructive">
          {errorMessage}
        </p>
      ) : null}

      <p className="text-[11px] text-muted-foreground">
        Decisions are appended to the audit trail. Accepting records a human-approved relationship
        between mentions — it does not verify identity.
      </p>
    </section>
  );
}
