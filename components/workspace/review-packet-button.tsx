import { ArchiveIcon } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface ReviewPacketButtonProps {
  readonly caseId: string
}

/** Direct one-click download of the assembled review bundle. */
export function ReviewPacketButton({ caseId }: ReviewPacketButtonProps) {
  return (
    <a
      href={`/api/cases/${caseId}/review-packet`}
      download
      aria-label="Download review packet ZIP"
      className={cn(buttonVariants({ variant: "default", size: "sm" }))}
    >
      <ArchiveIcon aria-hidden="true" />
      Review packet ZIP
    </a>
  )
}
