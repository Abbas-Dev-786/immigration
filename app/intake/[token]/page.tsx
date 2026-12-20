import type { Metadata } from "next"
import { ShieldAlertIcon } from "lucide-react"

import { ClientIntakeInterview } from "@/components/intake/client-intake-interview"
import { getCaseById } from "@/lib/data/cases"
import { getClientById } from "@/lib/data/clients"
import {
  getIntakeSessionForPublicView,
  listIntakeAnswers,
  touchIntakeSession,
} from "@/lib/data/intakes"
import { parseIntakeSummary } from "@/lib/intake/summary"
import { getPlaybook } from "@/lib/playbooks/catalog"
import { createAdminClient } from "@/lib/supabase/admin"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Client intake",
  robots: { index: false, follow: false },
}

function IntakeUnavailable() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/25 px-4 py-10">
      <div className="flex max-w-md flex-col items-center gap-3 rounded-3xl border bg-card p-8 text-center shadow-sm">
        <ShieldAlertIcon
          className="size-8 text-muted-foreground"
          aria-hidden="true"
        />
        <h1 className="text-xl font-semibold">Intake link unavailable</h1>
        <p className="text-sm text-muted-foreground">
          This link is invalid, expired, or has been replaced. Ask your
          consultant for a new intake link.
        </p>
      </div>
    </div>
  )
}

export default async function ClientIntakePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const admin = createAdminClient()
  const session = await getIntakeSessionForPublicView(admin, token)
  if (session === null) return <IntakeUnavailable />

  const playbook = getPlaybook(session.playbook_key, session.playbook_version)
  if (playbook === null) return <IntakeUnavailable />

  const [caseRow, answers] = await Promise.all([
    getCaseById(admin, session.case_id),
    listIntakeAnswers(admin, session.id),
  ])
  if (caseRow === null) return <IntakeUnavailable />

  const client =
    caseRow.client_id !== null
      ? await getClientById(admin, caseRow.client_id)
      : null
  await touchIntakeSession(admin, session.id).catch(() => undefined)

  const answerMap: Record<string, string> = {}
  for (const answer of answers)
    answerMap[answer.question_key] = answer.answer_text

  return (
    <ClientIntakeInterview
      token={token}
      caseTitle={caseRow.title}
      clientName={client?.full_name ?? null}
      playbook={playbook}
      initialAnswers={answerMap}
      initialCompleted={session.status === "completed"}
      initialSummary={parseIntakeSummary(session.summary)}
      summaryStatus={session.summary_status}
    />
  )
}
