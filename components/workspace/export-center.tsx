"use client"

import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import {
  ArchiveIcon,
  BracesIcon,
  ChevronDownIcon,
  FileDownIcon,
  FileTextIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export interface ExportCenterProps {
  readonly caseId: string
}

const downloadItemClass =
  "relative flex cursor-default items-center gap-2.5 rounded-2xl px-3 py-2 text-sm font-medium outline-hidden select-none focus:bg-accent focus:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

function DownloadItem({
  href,
  label,
  format,
}: {
  readonly href: string
  readonly label: string
  readonly format: "Markdown" | "JSON" | "ZIP"
}) {
  const Icon =
    format === "ZIP" ? ArchiveIcon : format === "JSON" ? BracesIcon : FileTextIcon

  return (
    <MenuPrimitive.LinkItem
      href={href}
      download
      label={`${label} ${format}`}
      aria-label={`${label} ${format}`}
      className={downloadItemClass}
    >
      <Icon aria-hidden="true" />
      <span className="flex-1">{label}</span>
      <span className="text-xs text-muted-foreground">{format}</span>
    </MenuPrimitive.LinkItem>
  )
}

export function ExportCenter({ caseId }: ExportCenterProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="sm">
            <FileDownIcon aria-hidden="true" />
            Export
            <ChevronDownIcon aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Review packet</DropdownMenuLabel>
          <DownloadItem
            href={`/api/cases/${caseId}/review-packet`}
            label="Review packet"
            format="ZIP"
          />
          <p className="px-3 pb-1.5 text-xs text-muted-foreground">
            Documents + reports in one bundle
          </p>
        </DropdownMenuGroup>

        <DropdownMenuGroup>
          <DropdownMenuLabel>Proof pack</DropdownMenuLabel>
          <DownloadItem
            href={`/api/cases/${caseId}/proof-pack?format=md`}
            label="Proof pack"
            format="Markdown"
          />
          <DownloadItem
            href={`/api/cases/${caseId}/proof-pack?format=json`}
            label="Proof pack"
            format="JSON"
          />
          <p className="px-3 pb-1.5 text-xs text-muted-foreground">
            Audit artifact — not a legal filing
          </p>
        </DropdownMenuGroup>

        <DropdownMenuGroup>
          <DropdownMenuLabel>Case record</DropdownMenuLabel>
          <DownloadItem
            href={`/api/cases/${caseId}/export?format=md`}
            label="Case record"
            format="Markdown"
          />
          <DownloadItem
            href={`/api/cases/${caseId}/export?format=json`}
            label="Case record"
            format="JSON"
          />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
