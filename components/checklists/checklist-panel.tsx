"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  CheckCircle2Icon,
  CopyIcon,
  LinkIcon,
  Loader2Icon,
  MailIcon,
  MessageSquareQuoteIcon,
  PlusIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
} from "lucide-react"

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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { useToastManager } from "@/components/ui/toast"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import { summarizeChecklist } from "@/lib/checklists/progress"
import { formatDateTime } from "@/lib/format"
import type {
  ChecklistItemResponse,
  ChecklistItemRow,
  ChecklistStatus,
  ClientRow,
  DocumentRow,
  PortalLinkResponse,
  ReminderResponse,
} from "@/lib/types"
import { cn } from "@/lib/utils"

const STATUS_LABELS: Readonly<Record<ChecklistStatus, string>> = {
  missing: "Missing",
  received: "Received",
  needs_review: "Needs review",
  approved: "Approved",
}

const STATUS_CLASSES: Readonly<Record<ChecklistStatus, string>> = {
  missing: "border-border bg-muted text-muted-foreground",
  received:
    "border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100",
  needs_review: "border-destructive/30 bg-destructive/10 text-destructive",
  approved:
    "border-emerald-300/70 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100",
}

export interface ChecklistPanelProps {
  readonly caseId: string
  readonly client: ClientRow | null
  readonly items: readonly ChecklistItemRow[]
  readonly documents: readonly DocumentRow[]
}

export function ChecklistPanel({
  caseId,
  client,
  items,
  documents,
}: ChecklistPanelProps) {
  const router = useRouter()
  const toastManager = useToastManager()
  const summary = useMemo(() => summarizeChecklist(items), [items])
  const documentsByItem = useMemo(() => {
    const grouped = new Map<string, DocumentRow[]>()
    for (const document of documents) {
      if (document.checklist_item_id === null) continue
      const existing = grouped.get(document.checklist_item_id)
      if (existing === undefined)
        grouped.set(document.checklist_item_id, [document])
      else existing.push(document)
    }
    return grouped
  }, [documents])

  const [portalUrl, setPortalUrl] = useState<string | null>(null)
  const [portalExpiresAt, setPortalExpiresAt] = useState<string | null>(null)
  const [isCreatingLink, setIsCreatingLink] = useState(false)
  const [copied, setCopied] = useState(false)
  const [busyItemId, setBusyItemId] = useState<string | null>(null)
  const [newTitle, setNewTitle] = useState("")
  const [newDescription, setNewDescription] = useState("")
  const [isAdding, setIsAdding] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [reminder, setReminder] = useState<{
    readonly channel: "email" | "whatsapp"
    readonly actionUrl: string
    readonly body: string
  } | null>(null)
  const [isPreparingReminder, setIsPreparingReminder] = useState(false)
  const missingItems = useMemo(
    () => items.filter((item) => item.status === "missing"),
    [items]
  )

  async function handleCreateLink() {
    if (isCreatingLink) return
    setIsCreatingLink(true)
    setCopied(false)
    try {
      const result = await apiRequest<PortalLinkResponse>(
        `/api/cases/${caseId}/portal-link`,
        { method: "POST" }
      )
      setPortalUrl(new URL(result.path, window.location.origin).toString())
      setPortalExpiresAt(result.expiresAt)
      toastManager.add({ title: "Client upload link created", type: "success" })
    } catch (error) {
      toastManager.add({
        title: "Could not create upload link",
        description:
          error instanceof ApiClientError
            ? error.message
            : "Try again in a moment.",
        type: "error",
      })
    } finally {
      setIsCreatingLink(false)
    }
  }

  async function handleCopyLink() {
    if (portalUrl === null) return
    try {
      await navigator.clipboard.writeText(portalUrl)
      setCopied(true)
      toastManager.add({ title: "Upload link copied", type: "success" })
    } catch {
      toastManager.add({
        title: "Copy failed",
        description: "Select the link and copy it manually.",
        type: "error",
      })
    }
  }

  async function handlePrepareReminder(channel: "email" | "whatsapp") {
    if (isPreparingReminder) return
    setIsPreparingReminder(true)
    try {
      const result = await apiRequest<ReminderResponse>(
        `/api/cases/${caseId}/reminders`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ channel }),
        }
      )
      setReminder({
        channel,
        actionUrl: result.actionUrl,
        body: result.reminder.body,
      })
      toastManager.add({
        title:
          channel === "email" ? "Email draft ready" : "WhatsApp message ready",
        description:
          "Open the draft or copy the message to send it from your own account.",
        type: "success",
      })
    } catch (error) {
      toastManager.add({
        title: "Could not prepare reminder",
        description:
          error instanceof ApiClientError
            ? error.message
            : "Try again in a moment.",
        type: "error",
      })
    } finally {
      setIsPreparingReminder(false)
    }
  }

  async function handleCopyReminder() {
    if (reminder === null) return
    try {
      await navigator.clipboard.writeText(reminder.body)
      toastManager.add({ title: "Reminder message copied", type: "success" })
    } catch {
      toastManager.add({
        title: "Copy failed",
        description: "Open the draft and copy the message manually.",
        type: "error",
      })
    }
  }

  async function handleChecklistAction(
    itemId: string,
    action: "approve" | "reopen"
  ) {
    if (busyItemId !== null) return
    setBusyItemId(itemId)
    try {
      await apiRequest<ChecklistItemResponse>(
        `/api/cases/${caseId}/checklist/${itemId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      )
      toastManager.add({
        title:
          action === "approve"
            ? "Checklist item approved"
            : "Checklist item reopened",
        type: "success",
      })
      router.refresh()
    } catch (error) {
      toastManager.add({
        title: "Could not update checklist item",
        description:
          error instanceof ApiClientError
            ? error.message
            : "Try again in a moment.",
        type: "error",
      })
    } finally {
      setBusyItemId(null)
    }
  }

  async function handleAddItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isAdding) return
    const title = newTitle.trim()
    if (title.length === 0) {
      setFormError("Enter a checklist item title.")
      return
    }

    setFormError(null)
    setIsAdding(true)
    try {
      const description = newDescription.trim()
      await apiRequest<ChecklistItemResponse>(
        `/api/cases/${caseId}/checklist`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            description: description.length > 0 ? description : null,
            required: true,
          }),
        }
      )
      setNewTitle("")
      setNewDescription("")
      toastManager.add({ title: "Checklist item added", type: "success" })
      router.refresh()
    } catch (error) {
      setFormError(
        error instanceof ApiClientError
          ? error.message
          : "Could not add the checklist item."
      )
    } finally {
      setIsAdding(false)
    }
  }

  return (
    <Card size="sm" aria-label="Client document checklist">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheckIcon className="size-4 text-primary" aria-hidden="true" />
          Client checklist
        </CardTitle>
        <CardDescription>
          Collect documents from your client and record the consultant&apos;s
          review.
          {client !== null ? (
            <>
              {" "}
              <span className="font-medium text-foreground">
                {client.full_name}
              </span>
              {client.email !== null || client.phone !== null ? (
                <span>
                  {" · "}
                  {[client.email, client.phone]
                    .filter((value): value is string => value !== null)
                    .join(" · ")}
                </span>
              ) : null}
            </>
          ) : (
            " No client contact is linked to this case."
          )}
        </CardDescription>
        <CardAction>
          <span className="text-xs text-muted-foreground">
            {summary.approvedCount} of {summary.total} approved
          </span>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Progress
            value={summary.completionPercent}
            aria-label="Checklist completion"
            aria-valuetext={`${summary.approvedCount} of ${summary.total} checklist items approved`}
          />
          <p className="text-xs text-muted-foreground">
            {summary.receivedCount} received · {summary.needsReviewCount} need
            review · {summary.missingCount} missing · {summary.requiredApproved}{" "}
            of {summary.requiredTotal} required items approved
          </p>
        </div>

        <div className="flex flex-col gap-2 rounded-2xl border bg-muted/30 p-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium">Client upload link</p>
              <p className="text-xs text-muted-foreground">
                Create a new expiring link. Previous active links for this case
                stop working.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleCreateLink()}
              disabled={isCreatingLink}
              aria-busy={isCreatingLink}
            >
              {isCreatingLink ? (
                <Loader2Icon className="animate-spin" aria-hidden="true" />
              ) : (
                <LinkIcon aria-hidden="true" />
              )}
              {portalUrl === null
                ? "Create client upload link"
                : "Create new upload link"}
            </Button>
          </div>

          {portalUrl !== null ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="client-upload-link" className="text-xs">
                Client upload link
              </Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="client-upload-link"
                  value={portalUrl}
                  readOnly
                  onFocus={(event) => event.currentTarget.select()}
                  className="min-w-0 flex-1 font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopyLink()}
                >
                  {copied ? (
                    <CheckCircle2Icon aria-hidden="true" />
                  ) : (
                    <CopyIcon aria-hidden="true" />
                  )}
                  {copied ? "Copied" : "Copy link"}
                </Button>
              </div>
              {portalExpiresAt !== null ? (
                <p className="text-xs text-muted-foreground">
                  Link expires {formatDateTime(portalExpiresAt)}. Share it only
                  with this client.
                </p>
              ) : null}
              <p role="status" aria-live="polite" className="sr-only">
                {copied ? "Link copied." : "Upload link ready."}
              </p>
            </div>
          ) : null}
        </div>

        {client !== null && missingItems.length > 0 ? (
          <div className="flex flex-col gap-2 rounded-2xl border bg-muted/30 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">Client reminders</p>
                <p className="text-xs text-muted-foreground">
                  Prepare a message for the {missingItems.length} missing item
                  {missingItems.length === 1 ? "" : "s"}. Nothing is sent
                  automatically.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isPreparingReminder}
                  onClick={() => void handlePrepareReminder("email")}
                >
                  <MailIcon aria-hidden="true" />
                  Email reminder
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isPreparingReminder}
                  onClick={() => void handlePrepareReminder("whatsapp")}
                >
                  <MessageSquareQuoteIcon aria-hidden="true" />
                  WhatsApp reminder
                </Button>
              </div>
            </div>

            {reminder !== null ? (
              <div className="flex flex-col gap-2 rounded-xl border bg-background/70 p-3">
                <p className="text-xs break-words whitespace-pre-wrap text-muted-foreground">
                  {reminder.body}
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={reminder.actionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" })
                    )}
                  >
                    {reminder.channel === "email"
                      ? "Open email draft"
                      : "Open WhatsApp"}
                  </a>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleCopyReminder()}
                  >
                    <CopyIcon aria-hidden="true" />
                    Copy message
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <ul className="flex flex-col gap-2" aria-label="Checklist items">
          {items.map((item) => {
            const itemDocuments = documentsByItem.get(item.id) ?? []
            const isBusy = busyItemId === item.id
            return (
              <li key={item.id} className="rounded-2xl border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{item.title}</p>
                      <Badge variant="outline">
                        {item.required ? "Required" : "Optional"}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={STATUS_CLASSES[item.status]}
                      >
                        {STATUS_LABELS[item.status]}
                      </Badge>
                    </div>
                    {item.description !== null ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {item.description}
                      </p>
                    ) : null}
                  </div>

                  {item.status !== "approved" && itemDocuments.length > 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      aria-label={`Approve ${item.title}`}
                      onClick={() =>
                        void handleChecklistAction(item.id, "approve")
                      }
                    >
                      {isBusy ? (
                        <Loader2Icon
                          className="animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <CheckCircle2Icon aria-hidden="true" />
                      )}
                      Approve
                    </Button>
                  ) : null}
                  {item.status === "approved" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      aria-label={`Reopen ${item.title}`}
                      onClick={() =>
                        void handleChecklistAction(item.id, "reopen")
                      }
                    >
                      {isBusy ? (
                        <Loader2Icon
                          className="animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <RotateCcwIcon aria-hidden="true" />
                      )}
                      Reopen
                    </Button>
                  ) : null}
                </div>

                {itemDocuments.length > 0 ? (
                  <ul
                    className="mt-2 flex flex-col gap-1 border-t pt-2"
                    aria-label={`Documents for ${item.title}`}
                  >
                    {itemDocuments.map((document) => (
                      <li
                        key={document.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <span className="min-w-0 font-medium break-all">
                          {document.filename}
                        </span>
                        <span className="text-muted-foreground">
                          {document.upload_source === "client"
                            ? "Uploaded by client"
                            : "Uploaded by consultant"}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            )
          })}
        </ul>

        <form
          onSubmit={handleAddItem}
          className="flex flex-col gap-3 rounded-2xl border border-dashed p-3"
        >
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium">Add a checklist item</p>
            <p className="text-xs text-muted-foreground">
              Add a case-specific requirement after checking the client&apos;s
              intake.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-checklist-title">
                New checklist item title
              </Label>
              <Input
                id="new-checklist-title"
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                maxLength={160}
                placeholder="e.g. Police clearance certificate"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-checklist-description">
                New checklist item description (optional)
              </Label>
              <Input
                id="new-checklist-description"
                value={newDescription}
                onChange={(event) => setNewDescription(event.target.value)}
                maxLength={500}
                placeholder="Short instruction for the client"
              />
            </div>
          </div>
          {formError !== null ? (
            <p role="alert" className="text-xs text-destructive">
              {formError}
            </p>
          ) : null}
          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={isAdding}
            >
              {isAdding ? (
                <Loader2Icon className="animate-spin" aria-hidden="true" />
              ) : (
                <PlusIcon aria-hidden="true" />
              )}
              Add item
            </Button>
          </div>
        </form>

        <p className="text-xs text-muted-foreground">
          Starter checklist only — verify every item against the current
          official requirements and this client&apos;s intake. This workspace
          does not provide legal advice or predict approval.
        </p>
      </CardContent>
    </Card>
  )
}
