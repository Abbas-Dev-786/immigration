import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  Clock3Icon,
  FilePlusIcon,
  FileTextIcon,
  PlayIcon,
  ScaleIcon,
  Trash2Icon,
} from "lucide-react"

import { getReviewActionLabel, shortDocumentLabel } from "@/lib/labels"
import { formatDateTime } from "@/lib/format"
import type { AuditEventItem, CandidateWithEvidence, Json } from "@/lib/types"

function payloadString(
  payload: Record<string, Json> | null,
  key: string
): string | null {
  if (payload === null) return null
  const value = payload[key]
  return typeof value === "string" ? value : null
}

function payloadNumber(
  payload: Record<string, Json> | null,
  key: string
): number | null {
  if (payload === null) return null
  const value = payload[key]
  return typeof value === "number" ? value : null
}

function describeEvent(
  event: AuditEventItem,
  candidateLabels: ReadonlyMap<string, string>
): { readonly title: string; readonly detail: string | null } {
  const payload = event.payload
  switch (event.eventType) {
    case "case_created":
      return { title: "Case created", detail: null }
    case "demo_case_loaded":
      return { title: "Synthetic demo case loaded", detail: null }
    case "portal_link_created":
      return {
        title: "Client upload link created",
        detail: "Previous active links were revoked",
      }
    case "checklist_item_created": {
      const title = payloadString(payload, "title")
      return {
        title: `Checklist item added${title !== null ? `: ${title}` : ""}`,
        detail: null,
      }
    }
    case "checklist_item_approved": {
      const title = payloadString(payload, "title")
      return {
        title: `Checklist item approved${title !== null ? `: ${title}` : ""}`,
        detail: null,
      }
    }
    case "checklist_item_reopened": {
      const title = payloadString(payload, "title")
      return {
        title: `Checklist item reopened${title !== null ? `: ${title}` : ""}`,
        detail: null,
      }
    }
    case "client_document_uploaded": {
      const filename = payloadString(payload, "filename")
      return {
        title: `Client document uploaded${filename !== null ? `: ${filename}` : ""}`,
        detail: null,
      }
    }
    case "intake_link_created":
      return {
        title: "Client intake link created",
        detail: "Previous active intake links were revoked",
      }
    case "intake_completed": {
      const answerCount = payloadNumber(payload, "answerCount")
      const summaryStatus = payloadString(payload, "summaryStatus")
      return {
        title: "Client intake interview completed",
        detail:
          answerCount !== null
            ? `${answerCount} answer(s)${summaryStatus !== null ? ` · AI brief: ${summaryStatus}` : ""}`
            : summaryStatus,
      }
    }
    case "qa_completed": {
      const findings = payloadNumber(payload, "findings")
      const critical = payloadNumber(payload, "critical")
      const warning = payloadNumber(payload, "warning")
      return {
        title: "Packet QA checks completed",
        detail:
          findings !== null
            ? `${findings} finding(s)${critical !== null && warning !== null ? ` · ${critical} critical, ${warning} warning` : ""}`
            : null,
      }
    }
    case "qa_finding_resolved":
    case "qa_finding_dismissed":
    case "qa_finding_reopened": {
      const ruleId = payloadString(payload, "ruleId")
      const action = event.eventType.replace(/^qa_finding_/, "")
      return {
        title: `QA finding ${action}${ruleId !== null ? `: ${ruleId}` : ""}`,
        detail: null,
      }
    }
    case "documents_prepared": {
      const versions = payloadNumber(payload, "versionsCreated")
      const packages = payloadNumber(payload, "packagesCreated")
      const errors = payloadNumber(payload, "errorCount")
      return {
        title: "Documents prepared",
        detail:
          versions !== null && packages !== null
            ? `${versions} derived file(s), ${packages} package(s)${errors ? `, ${errors} issue(s)` : ""}`
            : null,
      }
    }
    case "reminder_prepared": {
      const channel = payloadString(payload, "channel")
      const count = payloadNumber(payload, "missingItemCount")
      return {
        title: "Client reminder prepared",
        detail:
          channel !== null && count !== null
            ? `${channel} · ${count} missing item(s)`
            : channel,
      }
    }
    case "document_uploaded": {
      const filename = payloadString(payload, "filename")
      return {
        title: `Document uploaded${filename !== null ? `: ${filename}` : ""}`,
        detail: null,
      }
    }
    case "document_deleted": {
      const filename = payloadString(payload, "filename")
      return {
        title: `Document removed${filename !== null ? `: ${filename}` : ""}`,
        detail: null,
      }
    }
    case "run_started": {
      const mode = payloadString(payload, "mode")
      return {
        title: `Analysis run started${mode !== null ? ` (${mode})` : ""}`,
        detail: null,
      }
    }
    case "document_completed": {
      const mentions = payloadNumber(payload, "mentionCount")
      const facts = payloadNumber(payload, "factCount")
      return {
        title: "Document extraction completed",
        detail:
          mentions !== null && facts !== null
            ? `${mentions} mention(s), ${facts} fact(s)`
            : null,
      }
    }
    case "document_failed": {
      const code = payloadString(payload, "errorCode")
      return { title: "Document extraction failed", detail: code }
    }
    case "run_completed": {
      const status = payloadString(payload, "status")
      const completed = payloadNumber(payload, "documentsCompleted")
      const failed = payloadNumber(payload, "documentsFailed")
      return {
        title: `Analysis run ${status ?? "finished"}`,
        detail:
          completed !== null && failed !== null
            ? `${completed} completed, ${failed} failed`
            : null,
      }
    }
    case "review_accepted":
    case "review_rejected":
    case "review_deferred":
    case "review_reopened": {
      const candidateId = payloadString(payload, "candidateId")
      const label =
        candidateId !== null ? candidateLabels.get(candidateId) : undefined
      const action = event.eventType.replace(/^review_/, "")
      const note = payloadString(payload, "note")
      return {
        title: `Review: ${getReviewActionLabel(action)}${label !== undefined ? ` — ${label}` : ""}`,
        detail: note,
      }
    }
    default:
      return { title: event.eventType.replace(/_/g, " "), detail: null }
  }
}

function eventIcon(eventType: string) {
  if (eventType.startsWith("review_")) {
    return eventType === "review_rejected"
      ? AlertTriangleIcon
      : CheckCircle2Icon
  }
  switch (eventType) {
    case "case_created":
    case "demo_case_loaded":
    case "portal_link_created":
      return ScaleIcon
    case "checklist_item_approved":
      return CheckCircle2Icon
    case "checklist_item_created":
      return FilePlusIcon
    case "checklist_item_reopened":
      return Clock3Icon
    case "client_document_uploaded":
    case "document_uploaded":
      return FilePlusIcon
    case "document_deleted":
      return Trash2Icon
    case "run_started":
    case "run_completed":
      return PlayIcon
    case "document_failed":
      return AlertTriangleIcon
    case "document_completed":
      return FileTextIcon
    default:
      return Clock3Icon
  }
}

export interface AuditTimelineProps {
  readonly events: readonly AuditEventItem[]
  readonly candidates: readonly CandidateWithEvidence[]
}

export function AuditTimeline({ events, candidates }: AuditTimelineProps) {
  const candidateLabels = new Map(
    candidates.map((candidate) => [
      candidate.id,
      `${shortDocumentLabel(candidate.mentionA.documentFilename)} ↔ ${shortDocumentLabel(candidate.mentionB.documentFilename)}`,
    ])
  )

  if (events.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        No audit events yet.
      </p>
    )
  }

  return (
    <ol className="flex flex-col gap-2" aria-label="Audit timeline">
      {events.map((event) => {
        const described = describeEvent(event, candidateLabels)
        const Icon = eventIcon(event.eventType)
        return (
          <li
            key={event.id}
            className="flex items-start gap-3 rounded-2xl border p-3 text-sm"
          >
            <Icon
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{described.title}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(event.createdAt)}
                </p>
              </div>
              {described.detail !== null ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {described.detail}
                </p>
              ) : null}
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {event.actorEmail ?? "System / pipeline"}
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
