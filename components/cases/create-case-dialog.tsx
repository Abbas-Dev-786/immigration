"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon, PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { useToastManager } from "@/components/ui/toast"
import { ApiClientError, apiRequest } from "@/lib/api-client"
import { getChecklistTemplate } from "@/lib/checklists/templates"
import {
  DEFAULT_PLAYBOOK_KEY,
  PLAYBOOKS,
  getPlaybook,
} from "@/lib/playbooks/catalog"
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from "@/lib/constants"
import type { CaseCreateResponse } from "@/lib/types"

export function CreateCaseDialog() {
  const router = useRouter()
  const toastManager = useToastManager()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [clientName, setClientName] = useState("")
  const [clientEmail, setClientEmail] = useState("")
  const [clientPhone, setClientPhone] = useState("")
  const [playbookKey, setPlaybookKey] = useState<string>(DEFAULT_PLAYBOOK_KEY)
  const selectedPlaybook = getPlaybook(playbookKey)
  const selectedTemplate =
    selectedPlaybook !== null
      ? getChecklistTemplate(selectedPlaybook.templateKey)
      : null
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (!nextOpen) setErrorMessage(null)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return

    const trimmedTitle = title.trim()
    if (trimmedTitle.length === 0) {
      setErrorMessage("Title is required.")
      return
    }

    setErrorMessage(null)
    setIsSubmitting(true)
    try {
      const trimmedDescription = description.trim()
      const result = await apiRequest<CaseCreateResponse>("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          description:
            trimmedDescription.length > 0 ? trimmedDescription : null,
          client_name: clientName.trim().length > 0 ? clientName.trim() : null,
          client_email:
            clientEmail.trim().length > 0 ? clientEmail.trim() : null,
          client_phone:
            clientPhone.trim().length > 0 ? clientPhone.trim() : null,
          playbook_key: playbookKey.length > 0 ? playbookKey : null,
        }),
      })
      toastManager.add({ title: "Case created", type: "success" })
      setTitle("")
      setDescription("")
      setClientName("")
      setClientEmail("")
      setClientPhone("")
      setPlaybookKey(DEFAULT_PLAYBOOK_KEY)
      setOpen(false)
      router.push(`/cases/${result.case.id}`)
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError
          ? error.message
          : "Could not create the case. Try again."
      )
    } finally {
      setIsSubmitting(false)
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
          <DialogTitle>Create a client case</DialogTitle>
          <DialogDescription>
            Choose a country and route starter playbook for the intake interview
            and checklist. This demo still uses synthetic data only.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-4"
          noValidate
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="case-title">Title</Label>
            <Input
              id="case-title"
              name="title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={MAX_TITLE_LENGTH}
              placeholder="e.g. Asha Verma — study permit"
              autoComplete="off"
              required
              aria-invalid={errorMessage !== null || undefined}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="client-name">Client name (optional)</Label>
              <Input
                id="client-name"
                name="client_name"
                value={clientName}
                onChange={(event) => setClientName(event.target.value)}
                maxLength={200}
                placeholder="e.g. Asha Verma"
                autoComplete="off"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="client-email">Client email (optional)</Label>
              <Input
                id="client-email"
                name="client_email"
                type="email"
                value={clientEmail}
                onChange={(event) => setClientEmail(event.target.value)}
                maxLength={320}
                placeholder="client@example.test"
                autoComplete="off"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="client-phone">Client phone (optional)</Label>
              <Input
                id="client-phone"
                name="client_phone"
                value={clientPhone}
                onChange={(event) => setClientPhone(event.target.value)}
                maxLength={50}
                placeholder="+91…"
                autoComplete="off"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="starter-playbook">Starter playbook</Label>
              <NativeSelect
                id="starter-playbook"
                name="playbook_key"
                value={playbookKey}
                onChange={(event) => setPlaybookKey(event.target.value)}
                className="w-full"
              >
                {PLAYBOOKS.map((playbook) => (
                  <NativeSelectOption key={playbook.key} value={playbook.key}>
                    {playbook.countryName} — {playbook.routeName}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 rounded-xl border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">
              {selectedPlaybook?.name ?? "Starter playbook"}
            </p>
            {selectedPlaybook !== null ? (
              <p>
                v{selectedPlaybook.version} ·{" "}
                {selectedPlaybook.questions.length} questions ·{" "}
                {selectedTemplate?.items.length ?? 0} checklist items
              </p>
            ) : null}
            <p className="leading-relaxed">{selectedPlaybook?.description}</p>
            <p className="leading-relaxed">
              {selectedPlaybook?.verificationNote}
            </p>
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

          <p
            role="alert"
            aria-live="polite"
            className="min-h-5 text-sm text-destructive"
          >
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
  )
}
