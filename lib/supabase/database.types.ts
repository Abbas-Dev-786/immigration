/**
 * Database types for the Supabase schema defined in
 * `supabase/migrations/0001_init.sql`.
 *
 * Hand-maintained to match the migration exactly; keep this file in sync
 * whenever the schema changes. The shape matches what `@supabase/supabase-js`
 * expects for a typed `Database` generic.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

// ---------------------------------------------------------------------------
// Enums (mirror public.* enum types)
// ---------------------------------------------------------------------------

export type CaseStatus =
  "draft" | "processing" | "review" | "completed" | "failed"
export type DocumentStatus =
  "queued" | "processing" | "completed" | "failed" | "needs_review"
export type RunMode = "sequential" | "concurrent"
export type RunStatus =
  "queued" | "running" | "completed" | "partial" | "failed"
export type MentionExtractionStatus = "complete" | "partial" | "ambiguous"
export type AttributeType =
  | "name"
  | "alias"
  | "dob"
  | "document_id"
  | "document_expiry"
  | "document_date"
  | "signature"
  | "place"
  | "relationship"
  | "other"
export type SourceLocatorStatus = "verified" | "approximate" | "unavailable"
export type AmbiguityStatus = "none" | "ambiguous" | "partial" | "not_found"
export type ReviewStatus =
  "needs_review" | "accepted_by_reviewer" | "rejected_by_reviewer" | "deferred"
export type ExplanationStatus = "valid" | "rejected" | "not_generated"
export type CrossExaminationStatus = "valid" | "rejected" | "not_generated"
export type ComparisonStatus =
  "agree" | "possible_equivalent" | "conflict" | "missing" | "not_comparable"
export type ReviewAction = "accepted" | "rejected" | "deferred" | "reopened"
export type ChecklistStatus =
  "missing" | "received" | "needs_review" | "approved"
export type DocumentUploadSource = "consultant" | "client" | "demo"
export type DocumentVersionKind = "normalized" | "page" | "package"
export type QaSeverity = "info" | "warning" | "critical"
export type QaFindingStatus = "open" | "resolved" | "dismissed"
export type IntakeSessionStatus = "open" | "completed" | "revoked" | "expired"
export type IntakeSummaryStatus = "not_generated" | "valid" | "rejected"
export type CaseQuestionStatus =
  "answered" | "insufficient_evidence" | "rejected" | "not_generated"
export type IntakeFollowUpRoundStatus = "valid" | "rejected" | "not_generated"
export type RedTeamReviewStatus = "valid" | "rejected" | "not_generated"

// ---------------------------------------------------------------------------
// cases
// ---------------------------------------------------------------------------

export type CaseRow = {
  id: string
  owner_id: string
  title: string
  description: string | null
  status: CaseStatus
  is_synthetic: boolean
  client_id: string | null
  template_key: string | null
  playbook_key: string | null
  playbook_version: string | null
  created_at: string
  updated_at: string
}

export type CaseInsert = {
  id?: string
  owner_id: string
  title: string
  description?: string | null
  status?: CaseStatus
  is_synthetic?: boolean
  client_id?: string | null
  template_key?: string | null
  playbook_key?: string | null
  playbook_version?: string | null
  created_at?: string
  updated_at?: string
}

export type CaseUpdate = Partial<CaseInsert>

// ---------------------------------------------------------------------------
// processing_runs
// ---------------------------------------------------------------------------

export type ProcessingRunRow = {
  id: string
  case_id: string
  model_id: string
  prompt_version: string
  schema_version: string
  normalization_version: string
  ranking_version: string
  concurrency_limit: number
  mode: RunMode
  status: RunStatus
  started_at: string | null
  completed_at: string | null
  duration_ms: number | null
  metadata: Json
  created_at: string
}

export type ProcessingRunInsert = {
  id?: string
  case_id: string
  model_id: string
  prompt_version: string
  schema_version: string
  normalization_version: string
  ranking_version: string
  concurrency_limit: number
  mode?: RunMode
  status?: RunStatus
  started_at?: string | null
  completed_at?: string | null
  duration_ms?: number | null
  metadata?: Json
  created_at?: string
}

export type ProcessingRunUpdate = Partial<ProcessingRunInsert>

// ---------------------------------------------------------------------------
// documents
// ---------------------------------------------------------------------------

export type DocumentRow = {
  id: string
  case_id: string
  filename: string
  mime_type: string
  storage_path: string
  file_sha256: string
  page_count: number | null
  status: DocumentStatus
  error_code: string | null
  error_message: string | null
  extraction_run_id: string | null
  checklist_item_id: string | null
  upload_source: DocumentUploadSource
  created_at: string
  updated_at: string
}

export type DocumentInsert = {
  id?: string
  case_id: string
  filename: string
  mime_type: string
  storage_path: string
  file_sha256: string
  page_count?: number | null
  status?: DocumentStatus
  error_code?: string | null
  error_message?: string | null
  extraction_run_id?: string | null
  checklist_item_id?: string | null
  upload_source?: DocumentUploadSource
  created_at?: string
  updated_at?: string
}

export type DocumentUpdate = Partial<DocumentInsert>

// ---------------------------------------------------------------------------
// clients
// ---------------------------------------------------------------------------

export type ClientRow = {
  id: string
  owner_id: string
  full_name: string
  email: string | null
  phone: string | null
  created_at: string
  updated_at: string
}

export type ClientInsert = {
  id?: string
  owner_id: string
  full_name: string
  email?: string | null
  phone?: string | null
  created_at?: string
  updated_at?: string
}

export type ClientUpdate = Partial<ClientInsert>

// ---------------------------------------------------------------------------
// checklist_items
// ---------------------------------------------------------------------------

export type ChecklistItemRow = {
  id: string
  case_id: string
  title: string
  description: string | null
  category: string
  required: boolean
  status: ChecklistStatus
  sort_order: number
  single_package: boolean
  consultant_note: string | null
  approved_at: string | null
  created_at: string
  updated_at: string
}

export type ChecklistItemInsert = {
  id?: string
  case_id: string
  title: string
  description?: string | null
  category?: string
  required?: boolean
  status?: ChecklistStatus
  sort_order?: number
  single_package?: boolean
  consultant_note?: string | null
  approved_at?: string | null
  created_at?: string
  updated_at?: string
}

export type ChecklistItemUpdate = Partial<ChecklistItemInsert>

// ---------------------------------------------------------------------------
// document_versions
// ---------------------------------------------------------------------------

export type DocumentVersionRow = {
  id: string
  case_id: string
  source_document_id: string | null
  checklist_item_id: string | null
  kind: DocumentVersionKind
  filename: string
  storage_path: string
  mime_type: string
  size_bytes: number
  page_count: number | null
  sha256: string
  preparation_version: string
  metadata: Json
  created_by: string | null
  created_at: string
}

export type DocumentVersionInsert = {
  id?: string
  case_id: string
  source_document_id?: string | null
  checklist_item_id?: string | null
  kind: DocumentVersionKind
  filename: string
  storage_path: string
  mime_type: string
  size_bytes: number
  page_count?: number | null
  sha256: string
  preparation_version: string
  metadata?: Json
  created_by?: string | null
  created_at?: string
}

export type DocumentVersionUpdate = Partial<DocumentVersionInsert>

// ---------------------------------------------------------------------------
// upload_links
// ---------------------------------------------------------------------------

export type UploadLinkRow = {
  id: string
  case_id: string
  token_hash: string
  expires_at: string
  revoked_at: string | null
  created_by: string
  last_used_at: string | null
  created_at: string
}

export type UploadLinkInsert = {
  id?: string
  case_id: string
  token_hash: string
  expires_at: string
  revoked_at?: string | null
  created_by: string
  last_used_at?: string | null
  created_at?: string
}

export type UploadLinkUpdate = Partial<UploadLinkInsert>

// ---------------------------------------------------------------------------
// person_mentions
// ---------------------------------------------------------------------------

export type PersonMentionRow = {
  id: string
  document_id: string
  mention_key: string
  role_in_document: string | null
  display_name: string | null
  extraction_status: MentionExtractionStatus
  created_at: string
}

export type PersonMentionInsert = {
  id?: string
  document_id: string
  mention_key: string
  role_in_document?: string | null
  display_name?: string | null
  extraction_status?: MentionExtractionStatus
  created_at?: string
}

export type PersonMentionUpdate = Partial<PersonMentionInsert>

// ---------------------------------------------------------------------------
// attribute_facts
// ---------------------------------------------------------------------------

export type AttributeFactRow = {
  id: string
  person_mention_id: string
  attribute_type: AttributeType
  raw_value: string
  normalized_value: string | null
  normalization_method: string | null
  calendar_system: string | null
  identifier_type: string | null
  relationship_role: string | null
  relationship_person: string | null
  source_page: number | null
  source_quote: string | null
  source_locator_status: SourceLocatorStatus
  ambiguity_status: AmbiguityStatus
  extraction_model_id: string | null
  created_at: string
}

export type AttributeFactInsert = {
  id?: string
  person_mention_id: string
  attribute_type: AttributeType
  raw_value: string
  normalized_value?: string | null
  normalization_method?: string | null
  calendar_system?: string | null
  identifier_type?: string | null
  relationship_role?: string | null
  relationship_person?: string | null
  source_page?: number | null
  source_quote?: string | null
  source_locator_status?: SourceLocatorStatus
  ambiguity_status?: AmbiguityStatus
  extraction_model_id?: string | null
  created_at?: string
}

export type AttributeFactUpdate = Partial<AttributeFactInsert>

// ---------------------------------------------------------------------------
// candidate_matches
// ---------------------------------------------------------------------------

export type CandidateMatchRow = {
  id: string
  case_id: string
  mention_a_id: string
  mention_b_id: string
  ranking_score: number
  ranking_breakdown: Json
  review_label: string | null
  review_status: ReviewStatus
  conflict_count: number
  explanation: string | null
  explanation_fact_ids: string[]
  explanation_status: ExplanationStatus
  created_at: string
  updated_at: string
}

export type CandidateMatchInsert = {
  id?: string
  case_id: string
  mention_a_id: string
  mention_b_id: string
  ranking_score?: number
  ranking_breakdown?: Json
  review_label?: string | null
  review_status?: ReviewStatus
  conflict_count?: number
  explanation?: string | null
  explanation_fact_ids?: string[]
  explanation_status?: ExplanationStatus
  created_at?: string
  updated_at?: string
}

export type CandidateMatchUpdate = Partial<CandidateMatchInsert>

// ---------------------------------------------------------------------------
// match_evidence
// ---------------------------------------------------------------------------

export type MatchEvidenceRow = {
  id: string
  candidate_match_id: string
  attribute_type: string
  fact_a_id: string | null
  fact_b_id: string | null
  comparison_status: ComparisonStatus
  comparison_method: string
  details: Json
  created_at: string
}

export type MatchEvidenceInsert = {
  id?: string
  candidate_match_id: string
  attribute_type: string
  fact_a_id?: string | null
  fact_b_id?: string | null
  comparison_status: ComparisonStatus
  comparison_method: string
  details?: Json
  created_at?: string
}

export type MatchEvidenceUpdate = Partial<MatchEvidenceInsert>

// ---------------------------------------------------------------------------
// cross_examinations (append-only)
// ---------------------------------------------------------------------------

export type CrossExaminationRow = {
  id: string
  candidate_match_id: string
  status: CrossExaminationStatus
  advocate_summary: string
  prosecutor_summary: string
  advocate_fact_ids: string[]
  prosecutor_fact_ids: string[]
  reason: string | null
  generated_at: string
  model_id: string
  prompt_version: string
  schema_version: string
}

export type CrossExaminationInsert = {
  id?: string
  candidate_match_id: string
  status: CrossExaminationStatus
  advocate_summary: string
  prosecutor_summary: string
  advocate_fact_ids?: string[]
  prosecutor_fact_ids?: string[]
  reason?: string | null
  generated_at?: string
  model_id: string
  prompt_version: string
  schema_version: string
}

// Append-only: authenticated callers cannot update rows through the typed client.
export type CrossExaminationUpdate = never

// ---------------------------------------------------------------------------
// review_events (append-only)
// ---------------------------------------------------------------------------

export type ReviewEventRow = {
  id: string
  candidate_match_id: string
  actor_id: string
  actor_email: string | null
  action: ReviewAction
  note: string | null
  previous_status: string
  new_status: string
  created_at: string
}

export type ReviewEventInsert = {
  id?: string
  candidate_match_id: string
  actor_id: string
  actor_email?: string | null
  action: ReviewAction
  note?: string | null
  previous_status: string
  new_status: string
  created_at?: string
}

export type ReviewEventUpdate = Partial<ReviewEventInsert>

// ---------------------------------------------------------------------------
// case_events
// ---------------------------------------------------------------------------

export type CaseEventRow = {
  id: string
  case_id: string
  event_type: string
  actor_id: string | null
  payload: Json
  created_at: string
}

export type CaseEventInsert = {
  id?: string
  case_id: string
  event_type: string
  actor_id?: string | null
  payload?: Json
  created_at?: string
}

export type CaseEventUpdate = Partial<CaseEventInsert>

// ---------------------------------------------------------------------------
// qa_findings
// ---------------------------------------------------------------------------

export type QaFindingRow = {
  id: string
  case_id: string
  checklist_item_id: string | null
  document_id: string | null
  rule_id: string
  rule_version: string
  severity: QaSeverity
  status: QaFindingStatus
  fingerprint: string
  title: string
  description: string
  evidence: Json
  consultant_note: string | null
  resolved_by: string | null
  resolved_at: string | null
  created_at: string
  updated_at: string
}

export type QaFindingInsert = {
  id?: string
  case_id: string
  checklist_item_id?: string | null
  document_id?: string | null
  rule_id: string
  rule_version: string
  severity: QaSeverity
  status?: QaFindingStatus
  fingerprint: string
  title: string
  description: string
  evidence?: Json
  consultant_note?: string | null
  resolved_by?: string | null
  resolved_at?: string | null
  created_at?: string
  updated_at?: string
}

export type QaFindingUpdate = Partial<QaFindingInsert>

// ---------------------------------------------------------------------------
// reminders
// ---------------------------------------------------------------------------

export type ReminderRow = {
  id: string
  case_id: string
  channel: "email" | "whatsapp"
  recipient: string | null
  checklist_item_ids: string[]
  subject: string
  body: string
  created_by: string | null
  created_at: string
}

export type ReminderInsert = {
  id?: string
  case_id: string
  channel: "email" | "whatsapp"
  recipient?: string | null
  checklist_item_ids?: string[]
  subject: string
  body: string
  created_by?: string | null
  created_at?: string
}

export type ReminderUpdate = Partial<ReminderInsert>

// ---------------------------------------------------------------------------
// intake_sessions and intake_answers
// ---------------------------------------------------------------------------

export type IntakeSessionRow = {
  id: string
  case_id: string
  playbook_key: string
  playbook_version: string
  token_hash: string
  status: IntakeSessionStatus
  expires_at: string
  revoked_at: string | null
  completed_at: string | null
  summary: Json | null
  summary_status: IntakeSummaryStatus
  summary_cited_keys: string[]
  summary_reason: string | null
  created_by: string | null
  last_used_at: string | null
  created_at: string
  updated_at: string
}

export type IntakeSessionInsert = {
  id?: string
  case_id: string
  playbook_key: string
  playbook_version: string
  token_hash: string
  status?: IntakeSessionStatus
  expires_at: string
  revoked_at?: string | null
  completed_at?: string | null
  summary?: Json | null
  summary_status?: IntakeSummaryStatus
  summary_cited_keys?: string[]
  summary_reason?: string | null
  created_by?: string | null
  last_used_at?: string | null
  created_at?: string
  updated_at?: string
}

export type IntakeSessionUpdate = Partial<IntakeSessionInsert>

export type IntakeAnswerRow = {
  id: string
  intake_session_id: string
  question_key: string
  answer_text: string
  answered_at: string
  created_at: string
  updated_at: string
}

export type IntakeAnswerInsert = {
  id?: string
  intake_session_id: string
  question_key: string
  answer_text: string
  answered_at?: string
  created_at?: string
  updated_at?: string
}

export type IntakeAnswerUpdate = Partial<IntakeAnswerInsert>

// ---------------------------------------------------------------------------
// case_questions (append-only grounded case Q&A)
// ---------------------------------------------------------------------------

export type CaseQuestionRow = {
  id: string
  case_id: string
  question: string
  status: CaseQuestionStatus
  answer: string | null
  citations: Json
  reason: string | null
  model_id: string
  prompt_version: string
  schema_version: string
  duration_ms: number | null
  attempts: number | null
  usage: Json | null
  created_by: string | null
  created_at: string
}

export type CaseQuestionInsert = {
  id?: string
  case_id: string
  question: string
  status: CaseQuestionStatus
  answer?: string | null
  citations?: Json
  reason?: string | null
  model_id: string
  prompt_version: string
  schema_version: string
  duration_ms?: number | null
  attempts?: number | null
  usage?: Json | null
  created_by?: string | null
  created_at?: string
}

export type CaseQuestionUpdate = Partial<CaseQuestionInsert>

// ---------------------------------------------------------------------------
// intake_follow_up_rounds (append-only adaptive follow-up snapshots)
// ---------------------------------------------------------------------------

export type IntakeFollowUpRoundRow = {
  id: string
  case_id: string
  intake_session_id: string
  status: IntakeFollowUpRoundStatus
  follow_ups: Json
  cited_question_keys: string[]
  reason: string | null
  model_id: string
  prompt_version: string
  schema_version: string
  duration_ms: number | null
  attempts: number | null
  usage: Json | null
  created_by: string | null
  created_at: string
}

export type IntakeFollowUpRoundInsert = {
  id?: string
  case_id: string
  intake_session_id: string
  status: IntakeFollowUpRoundStatus
  follow_ups?: Json
  cited_question_keys?: string[]
  reason?: string | null
  model_id: string
  prompt_version: string
  schema_version: string
  duration_ms?: number | null
  attempts?: number | null
  usage?: Json | null
  created_by?: string | null
  created_at?: string
}

export type IntakeFollowUpRoundUpdate = Partial<IntakeFollowUpRoundInsert>

// ---------------------------------------------------------------------------
// red_team_reviews (append-only grounded pre-submission review)
// ---------------------------------------------------------------------------

export type RedTeamReviewRow = {
  id: string
  case_id: string
  status: RedTeamReviewStatus
  advocate_summary: string
  challenger_summary: string
  advocate_citation_ids: string[]
  challenger_citation_ids: string[]
  reason: string | null
  model_id: string
  prompt_version: string
  schema_version: string
  duration_ms: number | null
  attempts: number | null
  usage: Json | null
  created_by: string | null
  generated_at: string
}

export type RedTeamReviewInsert = {
  id?: string
  case_id: string
  status: RedTeamReviewStatus
  advocate_summary?: string
  challenger_summary?: string
  advocate_citation_ids?: string[]
  challenger_citation_ids?: string[]
  reason?: string | null
  model_id: string
  prompt_version: string
  schema_version: string
  duration_ms?: number | null
  attempts?: number | null
  usage?: Json | null
  created_by?: string | null
  generated_at?: string
}

export type RedTeamReviewUpdate = never

// ---------------------------------------------------------------------------
// Database generic (consumed by @supabase/supabase-js / @supabase/ssr)
// ---------------------------------------------------------------------------

export interface Database {
  public: {
    Tables: {
      cases: {
        Row: CaseRow
        Insert: CaseInsert
        Update: CaseUpdate
        Relationships: []
      }
      processing_runs: {
        Row: ProcessingRunRow
        Insert: ProcessingRunInsert
        Update: ProcessingRunUpdate
        Relationships: []
      }
      documents: {
        Row: DocumentRow
        Insert: DocumentInsert
        Update: DocumentUpdate
        Relationships: []
      }
      clients: {
        Row: ClientRow
        Insert: ClientInsert
        Update: ClientUpdate
        Relationships: []
      }
      checklist_items: {
        Row: ChecklistItemRow
        Insert: ChecklistItemInsert
        Update: ChecklistItemUpdate
        Relationships: []
      }
      upload_links: {
        Row: UploadLinkRow
        Insert: UploadLinkInsert
        Update: UploadLinkUpdate
        Relationships: []
      }
      document_versions: {
        Row: DocumentVersionRow
        Insert: DocumentVersionInsert
        Update: DocumentVersionUpdate
        Relationships: []
      }
      qa_findings: {
        Row: QaFindingRow
        Insert: QaFindingInsert
        Update: QaFindingUpdate
        Relationships: []
      }
      reminders: {
        Row: ReminderRow
        Insert: ReminderInsert
        Update: ReminderUpdate
        Relationships: []
      }
      intake_sessions: {
        Row: IntakeSessionRow
        Insert: IntakeSessionInsert
        Update: IntakeSessionUpdate
        Relationships: []
      }
      intake_answers: {
        Row: IntakeAnswerRow
        Insert: IntakeAnswerInsert
        Update: IntakeAnswerUpdate
        Relationships: []
      }
      case_questions: {
        Row: CaseQuestionRow
        Insert: CaseQuestionInsert
        Update: CaseQuestionUpdate
        Relationships: []
      }
      intake_follow_up_rounds: {
        Row: IntakeFollowUpRoundRow
        Insert: IntakeFollowUpRoundInsert
        Update: IntakeFollowUpRoundUpdate
        Relationships: []
      }
      red_team_reviews: {
        Row: RedTeamReviewRow
        Insert: RedTeamReviewInsert
        Update: RedTeamReviewUpdate
        Relationships: []
      }
      person_mentions: {
        Row: PersonMentionRow
        Insert: PersonMentionInsert
        Update: PersonMentionUpdate
        Relationships: []
      }
      attribute_facts: {
        Row: AttributeFactRow
        Insert: AttributeFactInsert
        Update: AttributeFactUpdate
        Relationships: []
      }
      candidate_matches: {
        Row: CandidateMatchRow
        Insert: CandidateMatchInsert
        Update: CandidateMatchUpdate
        Relationships: []
      }
      match_evidence: {
        Row: MatchEvidenceRow
        Insert: MatchEvidenceInsert
        Update: MatchEvidenceUpdate
        Relationships: []
      }
      cross_examinations: {
        Row: CrossExaminationRow
        Insert: CrossExaminationInsert
        Update: CrossExaminationUpdate
        Relationships: []
      }
      review_events: {
        Row: ReviewEventRow
        Insert: ReviewEventInsert
        Update: ReviewEventUpdate
        Relationships: []
      }
      case_events: {
        Row: CaseEventRow
        Insert: CaseEventInsert
        Update: CaseEventUpdate
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: { [_ in never]: never }
    Enums: {
      case_status: CaseStatus
      document_status: DocumentStatus
      run_mode: RunMode
      run_status: RunStatus
      mention_extraction_status: MentionExtractionStatus
      attribute_type: AttributeType
      source_locator_status: SourceLocatorStatus
      ambiguity_status: AmbiguityStatus
      review_status: ReviewStatus
      explanation_status: ExplanationStatus
      comparison_status: ComparisonStatus
      review_action: ReviewAction
      checklist_status: ChecklistStatus
      document_upload_source: DocumentUploadSource
      document_version_kind: DocumentVersionKind
    }
    CompositeTypes: { [_ in never]: never }
  }
}
