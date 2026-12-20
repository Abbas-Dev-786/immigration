import { describe, expect, it } from "vitest"

import { buildReminderDraft } from "@/lib/reminders/message"

describe("buildReminderDraft", () => {
  it("builds a plain, non-legal email draft listing missing items", () => {
    const draft = buildReminderDraft({
      caseTitle: "Asha — study permit",
      clientName: "Asha Verma",
      channel: "email",
      recipient: "asha@example.test",
      missingItems: ["Passport bio page", "Language test result"],
    })

    expect(draft.subject).toContain("Asha — study permit")
    expect(draft.body).toContain("Hi Asha Verma")
    expect(draft.body).toContain("- Passport bio page")
    expect(draft.body).toContain("- Language test result")
    expect(draft.body).toContain("secure upload link")
    expect(draft.body.toLowerCase()).not.toContain("approved")
    expect(draft.actionUrl).toMatch(/^mailto:asha%40example\.test\?subject=/)
    expect(draft.actionUrl).toContain("&body=")
  })

  it("builds a one-click WhatsApp link and normalizes phone digits", () => {
    const draft = buildReminderDraft({
      caseTitle: "Asha — study permit",
      clientName: "Asha Verma",
      channel: "whatsapp",
      recipient: "+91 99999 00000",
      missingItems: ["Passport bio page"],
    })

    expect(draft.actionUrl).toMatch(/^https:\/\/wa\.me\/919999900000\?text=/)
    expect(decodeURIComponent(draft.actionUrl)).toContain("Passport bio page")
  })

  it("falls back to WhatsApp's contact chooser when no phone number is present", () => {
    const draft = buildReminderDraft({
      caseTitle: "Asha — study permit",
      clientName: null,
      channel: "whatsapp",
      recipient: null,
      missingItems: ["Passport bio page"],
    })
    expect(draft.actionUrl).toMatch(/^https:\/\/wa\.me\/\?text=/)
  })
})
