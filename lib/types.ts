/**
 * Shared domain and API DTO types.
 *
 * Database row/insert/update types live in `lib/supabase/database.types.ts`
 * and are re-exported here for convenience.
 */

export type {
  AmbiguityStatus,
  AttributeFactInsert,
  AttributeFactRow,
  AttributeFactUpdate,
  AttributeType,
  CandidateMatchInsert,
  CandidateMatchRow,
  CandidateMatchUpdate,
  CaseEventInsert,
  ChecklistItemInsert,
  ChecklistItemRow,
  ChecklistItemUpdate,
  ChecklistStatus,
  ClientInsert,
  ClientRow,
  ClientUpdate,
  CaseEventRow,
  CaseInsert,
  CaseQuestionInsert,
  CaseQuestionRow,
  CaseQuestionStatus,
  CaseRow,
  CaseStatus,
  CaseUpdate,
  ComparisonStatus,
  CrossExaminationInsert,
  CrossExaminationRow,
  CrossExaminationStatus,
  CrossExaminationUpdate,
  Database,
  DocumentInsert,
  DocumentRow,
  DocumentStatus,
  DocumentUpdate,
  DocumentUploadSource,
  DocumentVersionInsert,
  DocumentVersionKind,
  DocumentVersionRow,
  DocumentVersionUpdate,
  ExplanationStatus,
  IntakeAnswerInsert,
  IntakeAnswerRow,
  IntakeAnswerUpdate,
  IntakeFollowUpRoundInsert,
  IntakeFollowUpRoundRow,
  IntakeFollowUpRoundStatus,
  IntakeSessionInsert,
  IntakeSessionRow,
  IntakeSessionStatus,
  IntakeSessionUpdate,
  IntakeSummaryStatus,
  Json,
  MatchEvidenceInsert,
  MatchEvidenceRow,
  MentionExtractionStatus,
  PersonMentionInsert,
  PersonMentionRow,
  ProcessingRunInsert,
  ProcessingRunRow,
  ProcessingRunUpdate,
  QaFindingInsert,
  QaFindingRow,
  QaFindingStatus,
  QaFindingUpdate,
  QaSeverity,
  RedTeamReviewInsert,
  RedTeamReviewRow,
  RedTeamReviewStatus,
  ReminderInsert,
  ReminderRow,
  ReminderUpdate,
  ReviewAction,
  ReviewEventRow,
  ReviewStatus,
  RunMode,
  RunStatus,
  SourceLocatorStatus,
  UploadLinkInsert,
  UploadLinkRow,
  UploadLinkUpdate,
} from "@/lib/supabase/database.types"

import type { ErrorBody } from "@/lib/errors"
import type { IntakeSummaryResult } from "@/lib/intake/summary"
import type {
  AttributeFactRow,
  CaseRow,
  ChecklistItemRow,
  ChecklistStatus,
  ComparisonStatus,
  DocumentRow,
  DocumentStatus,
  ExplanationStatus,
  IntakeAnswerRow,
  IntakeSessionRow,
  Json,
  MentionExtractionStatus,
  ProcessingRunRow,
  CaseQuestionRow,
  IntakeFollowUpRoundRow,
  QaFindingRow,
  RedTeamReviewRow,
  ReminderRow,
  ReviewAction,
  ReviewStatus,
} from "@/lib/supabase/database.types"

/** Authenticated user derived from verified JWT claims (`getClaims()`). */
export interface AuthUser {
  readonly id: string
  readonly email: string | null
}

/** `GET /api/cases` response. */
export interface CaseListResponse {
  readonly cases: CaseRow[]
}

/** `POST /api/cases` response. */
export interface CaseCreateResponse {
  readonly case: CaseRow
}

/** `GET /api/cases/[caseId]` response. */
export interface CaseSummaryResponse {
  readonly case: CaseRow
  readonly documents: DocumentRow[]
  readonly latestRun: ProcessingRunRow | null
  readonly counts: {
    readonly documents: number
    readonly candidates: number
  }
}

/** Per-file rejection entry returned by the upload endpoint. */
export interface RejectedUploadResponse {
  readonly filename: string
  readonly code: string
  readonly message: string
  readonly existingDocumentId?: string
}

/** `POST /api/cases/[caseId]/documents` response. */
export interface DocumentUploadResponse {
  readonly documents: DocumentRow[]
  readonly rejected: RejectedUploadResponse[]
}

/** `POST /api/demo-case` response. */
export interface DemoCaseResponse {
  readonly caseId: string
}

export type { ErrorBody }

/** Person mention with its facts and source document label (`GET .../mentions`). */
export interface MentionWithFacts {
  readonly id: string
  readonly documentId: string
  readonly documentFilename: string
  readonly mentionKey: string
  readonly roleInDocument: string | null
  readonly displayName: string | null
  readonly extractionStatus: MentionExtractionStatus
  readonly facts: AttributeFactRow[]
}

/** `GET /api/cases/[caseId]/mentions` response. */
export interface MentionsResponse {
  readonly mentions: MentionWithFacts[]
}

/** `GET /api/cases/[caseId]/runs` response. */
export interface RunsResponse {
  readonly runs: ProcessingRunRow[]
}

/** `GET /api/cases/[caseId]/runs/[runId]` response. */
export interface RunDetailResponse {
  readonly run: ProcessingRunRow
  readonly documents: DocumentRow[]
}

/** Person-mention summary embedded in a candidate (facts included for quotes). */
export interface CandidateMentionSummary {
  readonly id: string
  readonly mentionKey: string
  readonly displayName: string | null
  readonly roleInDocument: string | null
  readonly documentId: string
  readonly documentFilename: string
  readonly facts: AttributeFactRow[]
}

/** One attribute-group evidence row of a candidate. */
export interface CandidateEvidenceItem {
  readonly id: string
  readonly attributeType: string
  readonly factAId: string | null
  readonly factBId: string | null
  readonly comparisonStatus: ComparisonStatus
  readonly comparisonMethod: string
  readonly details: Json
}

/** Append-only review decision shown in the candidate panel. */
export interface CandidateReviewEventItem {
  readonly id: string
  readonly action: ReviewAction
  readonly note: string | null
  readonly actorEmail: string | null
  readonly previousStatus: string
  readonly newStatus: string
  readonly createdAt: string
}

/** Candidate match with both mentions, evidence and review history. */
export interface CandidateWithEvidence {
  readonly id: string
  readonly caseId: string
  readonly rankingScore: number
  readonly rankingBreakdown: Json
  readonly reviewLabel: string | null
  readonly reviewStatus: ReviewStatus
  readonly conflictCount: number
  readonly explanation: string | null
  readonly explanationFactIds: string[]
  readonly explanationStatus: ExplanationStatus
  readonly mentionA: CandidateMentionSummary
  readonly mentionB: CandidateMentionSummary
  readonly evidence: CandidateEvidenceItem[]
  readonly reviewEvents: CandidateReviewEventItem[]
}

/** `GET /api/cases/[caseId]/candidates` response. */
export interface CandidatesResponse {
  readonly candidates: CandidateWithEvidence[]
}

/** One chronological audit entry (case event or review decision). */
export interface AuditEventItem {
  readonly id: string
  readonly source: "case" | "review"
  readonly eventType: string
  readonly actorEmail: string | null
  readonly payload: Record<string, Json> | null
  readonly createdAt: string
}

/** `GET /api/cases/[caseId]/audit` response. */
export interface AuditResponse {
  readonly events: AuditEventItem[]
}

/** `POST /api/candidates/[candidateId]/review` response. */
export interface ReviewActionResponse {
  readonly candidate: {
    readonly id: string
    readonly reviewStatus: ReviewStatus
  }
  readonly event: CandidateReviewEventItem
}

/** `POST /api/candidates/[candidateId]/explain` response. */
export interface ExplanationResponse {
  readonly candidate: {
    readonly id: string
    readonly explanation: string | null
    readonly explanationFactIds: string[]
    readonly explanationStatus: ExplanationStatus
  }
}

/** `POST /api/cases/[caseId]/portal-link` response. */
export interface PortalLinkResponse {
  readonly path: string
  readonly expiresAt: string
}

/** `POST /api/cases/[caseId]/checklist` and PATCH responses. */
export interface ChecklistItemResponse {
  readonly item: ChecklistItemRow
}

/** Safe document metadata shown to an unauthenticated client upload portal. */
export interface PortalDocumentSummary {
  readonly id: string
  readonly filename: string
  readonly status: DocumentStatus
  readonly created_at: string
}

/** Checklist item plus safe document summaries for the public upload page. */
export interface PortalChecklistItemView {
  readonly id: string
  readonly title: string
  readonly description: string | null
  readonly required: boolean
  readonly status: ChecklistStatus
  readonly documents: readonly PortalDocumentSummary[]
}

export interface PreparationErrorResponse {
  readonly documentId: string | null
  readonly filename: string
  readonly code: string
  readonly message: string
}

export interface PreparationResponse {
  readonly documentsProcessed: number
  readonly versionsCreated: number
  readonly packagesCreated: number
  readonly errors: readonly PreparationErrorResponse[]
}

export interface QaFindingResponse {
  readonly finding: QaFindingRow
}

export interface QaRunResponse {
  readonly findings: number
  readonly open: number
  readonly resolved: number
  readonly dismissed: number
  readonly critical: number
  readonly warning: number
  readonly info: number
}

export interface ReminderResponse {
  readonly reminder: ReminderRow
  readonly actionUrl: string
}

export interface IntakeLinkResponse {
  readonly path: string
  readonly expiresAt: string
  readonly playbookName: string
}

export interface IntakeAnswerResponse {
  readonly answer: IntakeAnswerRow
}

export interface IntakeCompleteResponse {
  readonly session: IntakeSessionRow
  readonly answers: readonly IntakeAnswerRow[]
  readonly summary: IntakeSummaryResult
}


/** `POST /api/cases/[caseId]/ask` response. */
export interface AskCaseResponse {
  readonly question: CaseQuestionRow
}


/** `POST /api/cases/[caseId]/intake/follow-ups` response. */
export interface IntakeFollowUpResponse {
  readonly round: IntakeFollowUpRoundRow
}


/** `POST /api/cases/[caseId]/red-team` response. */
export interface RedTeamReviewResponse {
  readonly review: RedTeamReviewRow
}
