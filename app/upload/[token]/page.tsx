import type { Metadata } from "next"
import { ShieldAlertIcon } from "lucide-react"

import { ClientUploadPortal } from "@/components/portal/client-upload-portal"
import { getCaseById } from "@/lib/data/cases"
import { listChecklistItems } from "@/lib/data/checklists"
import { getClientById } from "@/lib/data/clients"
import { listDocuments } from "@/lib/data/documents"
import { getActiveUploadLink, touchUploadLink } from "@/lib/data/upload-links"
import { getServerEnv } from "@/lib/env/server"
import { createAdminClient } from "@/lib/supabase/admin"
import type { PortalChecklistItemView } from "@/lib/types"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Upload documents",
  robots: { index: false, follow: false },
}

function UploadLinkUnavailable() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/25 px-4 py-10">
      <div className="flex max-w-md flex-col items-center gap-3 rounded-3xl border bg-card p-8 text-center shadow-sm">
        <ShieldAlertIcon
          className="size-8 text-muted-foreground"
          aria-hidden="true"
        />
        <h1 className="text-xl font-semibold">Upload link unavailable</h1>
        <p className="text-sm text-muted-foreground">
          This link is invalid, expired, or has been replaced. Ask your
          consultant for a new upload link.
        </p>
      </div>
    </div>
  )
}

export default async function ClientUploadPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const admin = createAdminClient()
  const link = await getActiveUploadLink(admin, token)
  if (link === null) return <UploadLinkUnavailable />

  const caseRow = await getCaseById(admin, link.case_id)
  if (caseRow === null) return <UploadLinkUnavailable />

  const [items, documents, client] = await Promise.all([
    listChecklistItems(admin, caseRow.id),
    listDocuments(admin, caseRow.id),
    caseRow.client_id !== null
      ? getClientById(admin, caseRow.client_id)
      : Promise.resolve(null),
  ])

  // Best-effort usage metadata; a failure must not block the client upload page.
  await touchUploadLink(admin, link.id).catch(() => undefined)

  const itemViews: PortalChecklistItemView[] = items.map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    required: item.required,
    status: item.status,
    documents: documents
      .filter((document) => document.checklist_item_id === item.id)
      .map((document) => ({
        id: document.id,
        filename: document.filename,
        status: document.status,
        created_at: document.created_at,
      })),
  }))

  const env = getServerEnv()
  return (
    <ClientUploadPortal
      token={token}
      caseTitle={caseRow.title}
      clientName={client?.full_name ?? null}
      items={itemViews}
      maxFileSizeMb={env.MAX_FILE_SIZE_MB}
    />
  )
}
