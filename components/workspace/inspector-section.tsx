import type { ReactNode } from "react"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"

export interface InspectorSectionProps {
  readonly id: string
  readonly title: string
  readonly description?: string | null
  readonly defaultOpen?: boolean
  readonly children: ReactNode
}

/**
 * One named, collapsible part of the candidate case file. The section supplies
 * the region landmark and Base UI supplies the native button and heading.
 */
export function InspectorSection({
  id,
  title,
  description = null,
  defaultOpen = false,
  children,
}: InspectorSectionProps) {
  const hasDescription = description !== null && description.trim().length > 0
  const descriptionId = hasDescription ? `${id}-description` : undefined

  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="border-b border-border/70 not-last:pb-1 last:border-b-0"
    >
      <Accordion
        defaultValue={defaultOpen ? [id] : []}
        className="rounded-none border-0 bg-transparent"
      >
        <AccordionItem value={id} className="border-0 data-open:bg-transparent">
          <AccordionTrigger
            aria-label={title}
            aria-describedby={descriptionId}
            className="min-h-11 items-center gap-3 px-0 py-3 hover:no-underline"
          >
            <span className="min-w-0 flex-1">
              <span
                id={`${id}-title`}
                className="block truncate text-sm font-semibold text-foreground"
              >
                {title}
              </span>
              {hasDescription ? (
                <span
                  id={descriptionId}
                  className="mt-0.5 block text-xs leading-relaxed font-normal [overflow-wrap:anywhere] break-words text-muted-foreground"
                >
                  {description}
                </span>
              ) : null}
            </span>
          </AccordionTrigger>
          <AccordionContent
            role="group"
            className="px-0 pt-0 [&_p:not(:last-child)]:mb-0!"
          >
            <div className="min-w-0">{children}</div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </section>
  )
}
