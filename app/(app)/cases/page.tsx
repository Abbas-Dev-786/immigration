import type { Metadata } from "next"

import { CaseList } from "@/components/cases/case-list"
import { CreateCaseDialog } from "@/components/cases/create-case-dialog"
import { DemoCaseButton } from "@/components/cases/demo-case-button"
import { requirePageUser } from "@/lib/auth"
import { listCases } from "@/lib/data/cases"
import { createServerSupabaseClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Cases" }

export default async function CasesPage() {
  await requirePageUser()
  const supabase = await createServerSupabaseClient()
  const cases = await listCases(supabase)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Cases</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Create a client case with a starter checklist and secure upload
            link, or load the eight-document demo packet to explore identity
            reconciliation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CreateCaseDialog />
          <DemoCaseButton />
        </div>
      </div>

      <CaseList cases={cases} />
    </div>
  )
}
