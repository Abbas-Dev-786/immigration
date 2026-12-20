"use client"

import { useMemo, useState } from "react"
import { Grid3X3Icon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  buildEvidenceMatrix,
  type EvidenceMatrixCell,
  type EvidenceMatrixRow,
} from "@/lib/evidence/matrix"
import type { Playbook } from "@/lib/playbooks/catalog"
import type {
  ComparisonStatus,
  DocumentRow,
  IntakeAnswerRow,
  MentionWithFacts,
} from "@/lib/types"

const STATUS_LABELS: Readonly<Record<ComparisonStatus, string>> = {
  agree: "Agree",
  possible_equivalent: "Possible match",
  conflict: "Conflict",
  missing: "No document yet",
  not_comparable: "Not comparable",
}

const STATUS_CLASSES: Readonly<Record<ComparisonStatus, string>> = {
  agree:
    "border-emerald-300/70 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-100",
  possible_equivalent:
    "border-sky-300/70 bg-sky-50 text-sky-950 dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-100",
  conflict:
    "border-destructive/30 bg-destructive/10 text-destructive dark:border-destructive/50",
  missing: "border-border bg-muted text-muted-foreground",
  not_comparable: "border-border bg-muted text-muted-foreground",
}

interface SelectedEvidence {
  readonly row: EvidenceMatrixRow
  readonly cell: EvidenceMatrixCell
  readonly documentFilename: string
}

export interface EvidenceMatrixPanelProps {
  readonly playbook: Playbook
  readonly answers: readonly IntakeAnswerRow[]
  readonly documents: readonly DocumentRow[]
  readonly mentions: readonly MentionWithFacts[]
}

export function EvidenceMatrixPanel({
  playbook,
  answers,
  documents,
  mentions,
}: EvidenceMatrixPanelProps) {
  const matrix = useMemo(() => {
    const facts = mentions.flatMap((mention) =>
      mention.facts.map((fact) => ({
        id: fact.id,
        documentId: mention.documentId,
        attributeType: fact.attribute_type,
        rawValue: fact.raw_value,
        calendarSystem: fact.calendar_system,
        identifierType: fact.identifier_type,
        relationshipRole: fact.relationship_role,
        relationshipPerson: fact.relationship_person,
        sourcePage: fact.source_page,
        sourceQuote: fact.source_quote,
        sourceLocatorStatus: fact.source_locator_status,
      }))
    )
    return buildEvidenceMatrix({
      playbook,
      answers: answers.map((answer) => ({
        question_key: answer.question_key,
        answer_text: answer.answer_text,
      })),
      documents: documents.map((document) => ({
        id: document.id,
        filename: document.filename,
      })),
      facts,
    })
  }, [playbook, answers, documents, mentions])

  const [selected, setSelected] = useState<SelectedEvidence | null>(null)
  return (
    <Card size="sm" aria-label="Case evidence matrix">
      <CardHeader>
        <CardTitle
          role="heading"
          aria-level={2}
          className="flex items-center gap-2 text-base"
        >
          <Grid3X3Icon className="size-4 text-primary" aria-hidden="true" />
          Case evidence matrix
        </CardTitle>
        <CardDescription>
          Compare what the client told you with what each document says. Select
          a document cell to open its source excerpt in the Evidence Lens.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="overflow-x-auto rounded-2xl border">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <caption className="sr-only">
              Cross-source comparison of client intake answers and document
              facts
            </caption>
            <thead className="bg-muted/40">
              <tr>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Attribute
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Client intake
                </th>
                {matrix.documents.map((document) => (
                  <th
                    key={document.id}
                    scope="col"
                    className="max-w-[220px] px-3 py-2.5 font-medium"
                  >
                    <span className="block truncate" title={document.filename}>
                      {document.filename}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map((row) => (
                <tr key={row.key} className="border-t align-top">
                  <th scope="row" className="px-3 py-3 font-medium">
                    <div className="flex flex-col gap-1.5">
                      <span>{row.label}</span>
                      <Badge
                        variant="outline"
                        className={`w-fit ${STATUS_CLASSES[row.status]}`}
                      >
                        {STATUS_LABELS[row.status]}
                      </Badge>
                    </div>
                  </th>
                  <td className="px-3 py-3">
                    {row.intake !== null ? (
                      <span className="break-words">{row.intake.value}</span>
                    ) : (
                      <span className="text-muted-foreground">
                        Not answered
                      </span>
                    )}
                  </td>
                  {matrix.documents.map((document) => {
                    const cell = row.cells.find(
                      (candidate) => candidate.documentId === document.id
                    )
                    if (cell === undefined) {
                      return (
                        <td
                          key={document.id}
                          className="px-3 py-3 text-muted-foreground"
                        >
                          —
                        </td>
                      )
                    }
                    const isSelected =
                      selected?.row.key === row.key &&
                      selected.cell.factId === cell.factId
                    return (
                      <td key={document.id} className="px-3 py-3">
                        <button
                          type="button"
                          aria-label={`Inspect ${row.label} evidence from ${document.filename}`}
                          aria-pressed={isSelected}
                          onClick={() =>
                            setSelected({
                              row,
                              cell,
                              documentFilename: document.filename,
                            })
                          }
                          className={`flex w-full flex-col gap-1 rounded-xl border px-2.5 py-2 text-left transition-colors hover:bg-muted/50 ${
                            isSelected
                              ? "border-primary bg-primary/[0.04]"
                              : "bg-background/60"
                          }`}
                        >
                          <span className="font-medium break-words">
                            {cell.value}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {STATUS_LABELS[cell.status]}
                          </span>
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {selected !== null ? (
          <div
            role="region"
            aria-label="Evidence lens"
            className="flex flex-col gap-3 rounded-2xl border bg-muted/30 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Evidence lens</h3>
                <p className="text-xs text-muted-foreground">
                  {selected.row.label} · {selected.documentFilename}
                </p>
              </div>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={() => setSelected(null)}
              >
                <XIcon aria-hidden="true" />
                Close
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border bg-background/70 p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  Client said
                </p>
                <p className="mt-1 text-sm font-medium break-words">
                  {selected.row.intake?.value ?? "Not answered"}
                </p>
              </div>
              <div className="rounded-xl border bg-background/70 p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  Document says
                </p>
                <p className="mt-1 text-sm font-medium break-words">
                  {selected.cell.value}
                </p>
              </div>
            </div>
            <div className="rounded-xl border bg-background/70 p-3">
              <p className="text-xs font-medium text-muted-foreground">
                Source excerpt
                {selected.cell.sourcePage !== null
                  ? ` · Page ${String(selected.cell.sourcePage)}`
                  : ""}
              </p>
              <blockquote className="mt-1 border-l-2 border-primary/40 pl-3 text-sm text-muted-foreground italic">
                {selected.cell.sourceQuote ??
                  "No quote was stored for this fact."}
              </blockquote>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Method: {selected.cell.method} · Status:{" "}
                {STATUS_LABELS[selected.cell.status]}
              </p>
            </div>
          </div>
        ) : null}

        {matrix.rows.every((row) => row.cells.length === 0) ? (
          <p className="rounded-2xl border border-dashed p-4 text-center text-xs text-muted-foreground">
            No matching document facts yet. Run analysis after uploading
            documents to populate the matrix.
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
