import { describe, expect, it } from "vitest"

import { buildQaFindings, type QaRuleInput } from "@/lib/qa/rules"

const NOW = new Date("2026-12-20T10:00:00.000Z")

function input(): QaRuleInput {
  return {
    now: NOW,
    staleFinancialDays: 90,
    checklistItems: [
      {
        id: "item-passport",
        title: "Passport bio page",
        category: "identity",
        required: true,
        status: "received",
      },
      {
        id: "item-finance",
        title: "Proof of funds and bank statements",
        category: "finance",
        required: true,
        status: "received",
      },
      {
        id: "item-missing",
        title: "Language test result",
        category: "education",
        required: true,
        status: "missing",
      },
      {
        id: "item-other",
        title: "Supporting document",
        category: "other",
        required: false,
        status: "received",
      },
    ],
    documents: [
      {
        id: "doc-a",
        filename: "passport.pdf",
        mimeType: "application/pdf",
        checklistItemId: "item-passport",
        status: "completed",
        errorMessage: null,
      },
      {
        id: "doc-b",
        filename: "statement.pdf",
        mimeType: "application/pdf",
        checklistItemId: "item-other",
        status: "completed",
        errorMessage: null,
      },
      {
        id: "doc-c",
        filename: "other-record.pdf",
        mimeType: "application/pdf",
        checklistItemId: "item-other",
        status: "completed",
        errorMessage: null,
      },
      {
        id: "doc-bank",
        filename: "bank-statement.pdf",
        mimeType: "application/pdf",
        checklistItemId: "item-finance",
        status: "completed",
        errorMessage: null,
      },
      {
        id: "doc-fail",
        filename: "broken-scan.pdf",
        mimeType: "application/pdf",
        checklistItemId: "item-other",
        status: "failed",
        errorMessage: "No readable text was found.",
      },
      {
        id: "doc-no-id",
        filename: "unclear-passport.pdf",
        mimeType: "application/pdf",
        checklistItemId: "item-passport",
        status: "completed",
        errorMessage: null,
      },
    ],
    facts: [
      fact("f-name-a", "doc-a", "name", "MARYAM RAHIMI"),
      fact("f-name-b", "doc-b", "name", "John Smith"),
      fact("f-name-c", "doc-c", "name", "MARYAM RAHIMI"),
      fact("f-name-bank", "doc-bank", "name", "MARYAM RAHIMI"),
      fact("f-name-noid", "doc-no-id", "name", "MARYAM RAHIMI"),
      fact("f-dob-a", "doc-a", "dob", "1990-03-21"),
      fact("f-dob-b", "doc-b", "dob", "1990-03-21"),
      fact("f-dob-c", "doc-c", "dob", "1991-03-21"),
      fact("f-passport-a", "doc-a", "document_id", "P1234567", {
        identifierType: "passport",
      }),
      fact("f-passport-b", "doc-b", "document_id", "P1234567", {
        identifierType: "passport",
      }),
      fact("f-passport-c", "doc-c", "document_id", "P7654321", {
        identifierType: "passport",
      }),
      fact("f-rel-a", "doc-a", "relationship", "father: Ahmad Rahimi", {
        relationshipRole: "father",
        relationshipPerson: "Ahmad Rahimi",
      }),
      fact("f-rel-b", "doc-b", "relationship", "father: Ahmad Rahimi", {
        relationshipRole: "father",
        relationshipPerson: "Ahmad Rahimi",
      }),
      fact("f-rel-c", "doc-c", "relationship", "sibling: Ahmad Rahimi", {
        relationshipRole: "sibling",
        relationshipPerson: "Ahmad Rahimi",
      }),
      fact("f-expiry", "doc-a", "document_expiry", "2020-01-01"),
      fact("f-statement-date", "doc-bank", "document_date", "2025-01-01"),
      fact("f-signature", "doc-bank", "signature", "Signature missing"),
    ],
  }
}

function fact(
  id: string,
  documentId: string,
  attributeType: QaRuleInput["facts"][number]["attributeType"],
  rawValue: string,
  extra: Partial<QaRuleInput["facts"][number]> = {}
): QaRuleInput["facts"][number] {
  return {
    id,
    documentId,
    attributeType,
    rawValue,
    calendarSystem: null,
    identifierType: null,
    relationshipRole: null,
    relationshipPerson: null,
    sourcePage: 1,
    sourceQuote: rawValue,
    sourceLocatorStatus: "verified",
    ...extra,
  }
}

describe("buildQaFindings", () => {
  it("produces the deterministic packet QA rule families", () => {
    const findings = buildQaFindings(input())
    const ruleIds = new Set(findings.map((finding) => finding.ruleId))

    expect(ruleIds).toEqual(
      new Set([
        "missing_required_item",
        "document_processing_failed",
        "name_mismatch",
        "dob_conflict",
        "document_identifier_conflict",
        "relationship_conflict",
        "document_expired",
        "financial_document_stale",
        "signature_missing",
        "document_type_mismatch",
      ])
    )
  })

  it("links findings to source facts, pages, and stable fingerprints", () => {
    const findings = buildQaFindings(input())
    const passportConflict = findings.find(
      (finding) => finding.ruleId === "document_identifier_conflict"
    )
    expect(passportConflict).toMatchObject({
      severity: "critical",
      documentId: "doc-a",
      evidence: expect.objectContaining({
        factIds: expect.arrayContaining(["f-passport-a", "f-passport-c"]),
        sourcePages: [1],
      }),
    })
    expect(passportConflict?.fingerprint).toContain(
      "document_identifier_conflict"
    )

    const expired = findings.find(
      (finding) => finding.ruleId === "document_expired"
    )
    expect(expired).toMatchObject({
      severity: "critical",
      documentId: "doc-a",
      evidence: expect.objectContaining({ factIds: ["f-expiry"] }),
    })

    const stale = findings.find(
      (finding) => finding.ruleId === "financial_document_stale"
    )
    expect(stale).toMatchObject({
      severity: "warning",
      documentId: "doc-bank",
    })

    const first = buildQaFindings(input())
    const second = buildQaFindings(input())
    expect(second.map((finding) => finding.fingerprint)).toEqual(
      first.map((finding) => finding.fingerprint)
    )
    expect(new Set(first.map((finding) => finding.fingerprint)).size).toBe(
      first.length
    )
  })

  it("does not flag matching names, dates, identifiers, or relationships as conflicts", () => {
    const findings = buildQaFindings({
      now: NOW,
      staleFinancialDays: 90,
      checklistItems: [],
      documents: [
        {
          id: "a",
          filename: "a.pdf",
          mimeType: "application/pdf",
          checklistItemId: null,
          status: "completed",
          errorMessage: null,
        },
        {
          id: "b",
          filename: "b.pdf",
          mimeType: "application/pdf",
          checklistItemId: null,
          status: "completed",
          errorMessage: null,
        },
      ],
      facts: [
        fact("name-a", "a", "name", "MARYAM RAHIMI"),
        fact("name-b", "b", "name", "Maryam Rahimi"),
        fact("dob-a", "a", "dob", "1990-03-21"),
        fact("dob-b", "b", "dob", "21 MAR 1990"),
        fact("id-a", "a", "document_id", "P1234567", {
          identifierType: "passport",
        }),
        fact("id-b", "b", "document_id", "p 1234567", {
          identifierType: "passport",
        }),
        fact("rel-a", "a", "relationship", "father", {
          relationshipRole: "father",
          relationshipPerson: "Ahmad Rahimi",
        }),
        fact("rel-b", "b", "relationship", "father", {
          relationshipRole: "father",
          relationshipPerson: "Ahmad Rahimi",
        }),
      ],
    })

    expect(
      findings.filter((finding) =>
        [
          "name_mismatch",
          "dob_conflict",
          "document_identifier_conflict",
          "relationship_conflict",
        ].includes(finding.ruleId)
      )
    ).toEqual([])
  })
})

describe("intake-to-document QA", () => {
  it("flags conflicting name, DOB, passport number, and passport expiry answers", () => {
    const base = input()
    const findings = buildQaFindings({
      ...base,
      documents: base.documents.filter((document) => document.id === "doc-a"),
      checklistItems: base.checklistItems.filter(
        (item) => item.id === "item-passport"
      ),
      facts: base.facts.filter((fact) => fact.documentId === "doc-a"),
      intakeFacts: [
        {
          questionKey: "full_name",
          canonicalKey: "full_name",
          value: "Asha Verma",
        },
        {
          questionKey: "date_of_birth",
          canonicalKey: "date_of_birth",
          value: "1992-04-20",
        },
        {
          questionKey: "passport_number",
          canonicalKey: "passport_number",
          value: "X9999999",
        },
        {
          questionKey: "passport_expiry",
          canonicalKey: "passport_expiry",
          value: "2035-01-01",
        },
      ],
    })

    const intakeRules = findings.filter((finding) =>
      finding.ruleId.startsWith("intake_")
    )
    expect(intakeRules.map((finding) => finding.ruleId).sort()).toEqual([
      "intake_dob_conflict",
      "intake_name_mismatch",
      "intake_passport_conflict",
      "intake_passport_expiry_conflict",
    ])
    expect(
      intakeRules.find(
        (finding) => finding.ruleId === "intake_passport_conflict"
      )
    ).toMatchObject({
      severity: "critical",
      documentId: "doc-a",
      evidence: expect.objectContaining({ questionKey: "passport_number" }),
    })
    expect(intakeRules.every((finding) => finding.evidence !== null)).toBe(true)
  })

  it("does not flag matching answers or placeholder passport answers", () => {
    const base = input()
    const findings = buildQaFindings({
      ...base,
      documents: base.documents.filter((document) => document.id === "doc-a"),
      checklistItems: base.checklistItems.filter(
        (item) => item.id === "item-passport"
      ),
      facts: base.facts.filter((fact) => fact.documentId === "doc-a"),
      intakeFacts: [
        {
          questionKey: "full_name",
          canonicalKey: "full_name",
          value: "Maryam Rahimi",
        },
        {
          questionKey: "date_of_birth",
          canonicalKey: "date_of_birth",
          value: "1990-03-21",
        },
        {
          questionKey: "passport_number",
          canonicalKey: "passport_number",
          value: "not available",
        },
        {
          questionKey: "passport_expiry",
          canonicalKey: "passport_expiry",
          value: "not available",
        },
      ],
    })

    expect(
      findings.filter((finding) => finding.ruleId.startsWith("intake_"))
    ).toEqual([])
  })
})
