// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { EvidenceMatrixPanel } from "@/components/evidence/evidence-matrix-panel"
import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "@/lib/playbooks/catalog"
import type {
  AttributeFactRow,
  DocumentRow,
  IntakeAnswerRow,
  MentionWithFacts,
} from "@/lib/types"

const PLAYBOOK = getPlaybook(DEFAULT_PLAYBOOK_KEY)!

const DOCUMENT: DocumentRow = {
  id: "doc-1",
  case_id: "case-1",
  filename: "passport.pdf",
  mime_type: "application/pdf",
  storage_path: "owner/case/doc-1.pdf",
  file_sha256: "a".repeat(64),
  page_count: 1,
  status: "completed",
  error_code: null,
  error_message: null,
  extraction_run_id: "run-1",
  checklist_item_id: "item-1",
  upload_source: "client",
  created_at: "2026-12-20T09:00:00.000Z",
  updated_at: "2026-12-20T09:01:00.000Z",
}

function fact(
  id: string,
  attributeType: AttributeFactRow["attribute_type"],
  rawValue: string,
  extra: Partial<AttributeFactRow> = {}
): AttributeFactRow {
  return {
    id,
    person_mention_id: "mention-1",
    attribute_type: attributeType,
    raw_value: rawValue,
    normalized_value: null,
    normalization_method: null,
    calendar_system: null,
    identifier_type: null,
    relationship_role: null,
    relationship_person: null,
    source_page: 1,
    source_quote: rawValue,
    source_locator_status: "verified",
    ambiguity_status: "none",
    extraction_model_id: "model",
    created_at: "2026-12-20T09:01:00.000Z",
    ...extra,
  }
}

const MENTIONS: MentionWithFacts[] = [
  {
    id: "mention-1",
    documentId: "doc-1",
    documentFilename: "passport.pdf",
    mentionKey: "p1",
    roleInDocument: "passport holder",
    displayName: "MARYAM RAHIMI",
    extractionStatus: "complete",
    facts: [
      fact("f-name", "name", "MARYAM RAHIMI"),
      fact("f-dob", "dob", "1990-03-21"),
      fact("f-passport", "document_id", "P1234567", {
        identifier_type: "passport",
      }),
      fact("f-expiry", "document_expiry", "2024-05-09"),
    ],
  },
]

const ANSWERS: IntakeAnswerRow[] = [
  {
    id: "a1",
    intake_session_id: "session-1",
    question_key: "full_name",
    answer_text: "Asha Verma",
    answered_at: "2026-12-20T09:00:00.000Z",
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:00:00.000Z",
  },
  {
    id: "a2",
    intake_session_id: "session-1",
    question_key: "date_of_birth",
    answer_text: "1990-03-21",
    answered_at: "2026-12-20T09:00:00.000Z",
    created_at: "2026-12-20T09:00:00.000Z",
    updated_at: "2026-12-20T09:00:00.000Z",
  },
]

afterEach(() => cleanup())

describe("EvidenceMatrixPanel", () => {
  it("shows cross-source states and opens the Evidence Lens on a document cell", () => {
    render(
      <EvidenceMatrixPanel
        playbook={PLAYBOOK}
        answers={ANSWERS}
        documents={[DOCUMENT]}
        mentions={MENTIONS}
      />
    )

    expect(screen.getByText("Case evidence matrix")).toBeVisible()
    expect(screen.getByText("Full name")).toBeVisible()
    expect(screen.getAllByText("Conflict").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Agree").length).toBeGreaterThan(0)
    expect(screen.getByText("P1234567")).toBeVisible()

    fireEvent.click(
      screen.getByRole("button", {
        name: "Inspect Passport number evidence from passport.pdf",
      })
    )

    expect(screen.getByText("Evidence lens")).toBeVisible()
    expect(screen.getByText("Client said")).toBeVisible()
    expect(screen.getByText("Document says")).toBeVisible()
    expect(screen.getAllByText("P1234567").length).toBeGreaterThan(0)
    expect(screen.getByText(/Page 1/)).toBeVisible()
  })
})
