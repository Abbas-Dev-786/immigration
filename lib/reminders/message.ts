export type ReminderChannel = "email" | "whatsapp"

export interface ReminderDraftInput {
  readonly caseTitle: string
  readonly clientName: string | null
  readonly channel: ReminderChannel
  readonly recipient: string | null
  readonly missingItems: readonly string[]
}

export interface ReminderDraft {
  readonly subject: string
  readonly body: string
  readonly actionUrl: string
}

export function buildReminderDraft(input: ReminderDraftInput): ReminderDraft {
  const greetingName = input.clientName?.trim() || "there"
  const subject = `Documents still needed for ${input.caseTitle}`
  const list = input.missingItems.map((item) => `- ${item}`).join("\n")
  const body = [
    `Hi ${greetingName},`,
    "",
    `We are still waiting for the following items for "${input.caseTitle}":`,
    list,
    "",
    "Please upload them using the secure upload link I shared with you. If you already sent one of these, reply and let us know so we can check it.",
    "",
    "Thank you.",
  ].join("\n")

  if (input.channel === "email") {
    const recipient = input.recipient?.trim() ?? ""
    return {
      subject,
      body,
      actionUrl: `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    }
  }

  const digits = (input.recipient ?? "").replace(/\D/g, "")
  const base = digits.length > 0 ? `https://wa.me/${digits}` : "https://wa.me/"
  return {
    subject,
    body,
    actionUrl: `${base}?text=${encodeURIComponent(`*${subject}*\n\n${body}`)}`,
  }
}
