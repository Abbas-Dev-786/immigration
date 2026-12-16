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
  CaseEventRow,
  CaseInsert,
  CaseRow,
  CaseStatus,
  CaseUpdate,
  ComparisonStatus,
  Database,
  DocumentInsert,
  DocumentRow,
  DocumentStatus,
  DocumentUpdate,
  ExplanationStatus,
  Json,
  MatchEvidenceInsert,
  MatchEvidenceRow,
  MentionExtractionStatus,
  PersonMentionInsert,
  PersonMentionRow,
  ProcessingRunInsert,
  ProcessingRunRow,
  ProcessingRunUpdate,
  ReviewAction,
  ReviewEventRow,
  ReviewStatus,
  RunMode,
  RunStatus,
  SourceLocatorStatus,
} from "@/lib/supabase/database.types";

import type { ErrorBody } from "@/lib/errors";
import type {
  AttributeFactRow,
  CaseRow,
  DocumentRow,
  MentionExtractionStatus,
  ProcessingRunRow,
} from "@/lib/supabase/database.types";

/** Authenticated user derived from verified JWT claims (`getClaims()`). */
export interface AuthUser {
  readonly id: string;
  readonly email: string | null;
}

/** `GET /api/cases` response. */
export interface CaseListResponse {
  readonly cases: CaseRow[];
}

/** `POST /api/cases` response. */
export interface CaseCreateResponse {
  readonly case: CaseRow;
}

/** `GET /api/cases/[caseId]` response. */
export interface CaseSummaryResponse {
  readonly case: CaseRow;
  readonly documents: DocumentRow[];
  readonly latestRun: ProcessingRunRow | null;
  readonly counts: {
    readonly documents: number;
    readonly candidates: number;
  };
}

/** Per-file rejection entry returned by the upload endpoint. */
export interface RejectedUploadResponse {
  readonly filename: string;
  readonly code: string;
  readonly message: string;
  readonly existingDocumentId?: string;
}

/** `POST /api/cases/[caseId]/documents` response. */
export interface DocumentUploadResponse {
  readonly documents: DocumentRow[];
  readonly rejected: RejectedUploadResponse[];
}

/** `POST /api/demo-case` response. */
export interface DemoCaseResponse {
  readonly caseId: string;
}

export type { ErrorBody };

/** Person mention with its facts and source document label (`GET .../mentions`). */
export interface MentionWithFacts {
  readonly id: string;
  readonly documentId: string;
  readonly documentFilename: string;
  readonly mentionKey: string;
  readonly roleInDocument: string | null;
  readonly displayName: string | null;
  readonly extractionStatus: MentionExtractionStatus;
  readonly facts: AttributeFactRow[];
}

/** `GET /api/cases/[caseId]/mentions` response. */
export interface MentionsResponse {
  readonly mentions: MentionWithFacts[];
}

/** `GET /api/cases/[caseId]/runs` response. */
export interface RunsResponse {
  readonly runs: ProcessingRunRow[];
}

/** `GET /api/cases/[caseId]/runs/[runId]` response. */
export interface RunDetailResponse {
  readonly run: ProcessingRunRow;
  readonly documents: DocumentRow[];
}
