/**
 * Application-wide constants.
 *
 * Version identifiers are stored on every `processing_runs` row so that
 * extraction, normalization, ranking and explanations remain reproducible.
 * Bump a version whenever the corresponding prompt, schema, rule set or
 * configuration changes.
 */

export const APP_NAME = "SideEye" as const
export const APP_TAGLINE =
  "Every claim gets a side-eye. Evidence-first immigration case preparation and review." as const

export const SYNTHETIC_DATA_BANNER =
  "Synthetic data demo — do not upload real client records" as const

// ---------------------------------------------------------------------------
// Version identifiers (recorded on processing runs)
// ---------------------------------------------------------------------------

export const PROMPT_VERSION = "extract_v4" as const
export const EXPLAIN_PROMPT_VERSION = "explain_v1" as const
export const EXTRACTION_SCHEMA_VERSION = "extraction_schema_v2" as const
export const EXPLANATION_SCHEMA_VERSION = "explanation_schema_v1" as const
export const NORMALIZATION_VERSION = "norm_v1" as const
export const RANKING_VERSION = "ranking_v1" as const
export const TRANSLITERATION_VERSION = "transliteration_table_v1" as const
export const PREPARATION_VERSION = "prep_v1" as const
export const QA_RULES_VERSION = "qa_rules_v1" as const
export const ASK_CASE_PROMPT_VERSION = "case_qa_v1" as const
export const FOLLOW_UP_PROMPT_VERSION = "intake_follow_up_v1" as const
export const RED_TEAM_PROMPT_VERSION = "red_team_v1" as const

// ---------------------------------------------------------------------------
// Fixed pipeline limits (non-tunable; env-tunable limits live in lib/env)
// ---------------------------------------------------------------------------

export const MAX_PAIRS_PER_CASE = 200
export const EXPLANATION_CONCURRENCY = 3
export const MAX_MENTIONS_PER_DOCUMENT = 8
export const MAX_FACTS_PER_MENTION = 20
export const SCANNED_TEXT_THRESHOLD_CHARS = 40
export const IMAGE_MAX_EDGE_PX = 1600
export const PDF_RENDER_SCALE = 1.5
export const JPEG_QUALITY = 82

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

export const STORAGE_BUCKET = "documents" as const
export const SIGNED_URL_TTL_SECONDS = 60

// Public upload abuse guard (per process instance; a distributed limiter can
// replace this behind the same interface when deployed across many instances).
export const PORTAL_UPLOAD_RATE_LIMIT = 20
export const PORTAL_UPLOAD_RATE_WINDOW_MS = 10 * 60 * 1000
export const INTAKE_ANSWER_RATE_LIMIT = 120
export const INTAKE_COMPLETE_RATE_LIMIT = 10
export const INTAKE_RATE_WINDOW_MS = 10 * 60 * 1000
export const SMART_SORT_RATE_LIMIT = 30
export const SMART_SORT_RATE_WINDOW_MS = 10 * 60 * 1000
export const CASE_AI_RATE_LIMIT = 30
export const CASE_AI_RATE_WINDOW_MS = 10 * 60 * 1000

// ---------------------------------------------------------------------------
// Input constraints
// ---------------------------------------------------------------------------

export const MAX_TITLE_LENGTH = 200
export const MAX_DESCRIPTION_LENGTH = 2000
export const MAX_REVIEW_NOTE_LENGTH = 1000
export const MIN_PASSWORD_LENGTH = 8
export const MAX_PASSWORD_LENGTH = 200
export const MAX_EMAIL_LENGTH = 320

export const SUPPORTED_MIME_TYPES = [
  "text/plain",
  "application/pdf",
  "image/png",
  "image/jpeg",
] as const
export type SupportedMimeType = (typeof SUPPORTED_MIME_TYPES)[number]

export const ALLOWED_UPLOAD_ACCEPT =
  ".pdf,.txt,.png,.jpg,.jpeg,application/pdf,text/plain,image/png,image/jpeg" as const

// ---------------------------------------------------------------------------
// Synthetic demo case (fixtures live in fixtures/synthetic-case/files)
// ---------------------------------------------------------------------------

export const DEMO_CASE_TITLE = "Synthetic Demo Case — Maryam Rahimi" as const
export const DEMO_CASE_DESCRIPTION =
  "Eight fictional records (D1–D8) demonstrating inconsistent names, a Jalali date of birth, a lookalike record, and a contradictory relationship claim. All documents are synthetic." as const

export const DEMO_FIXTURE_FILES = [
  { id: "D1", filename: "D1-passport-extract.pdf" },
  { id: "D2", filename: "D2-birth-certificate.pdf" },
  { id: "D3", filename: "D3-previous-application.pdf" },
  { id: "D4", filename: "D4-travel-record.txt" },
  { id: "D5", filename: "D5-family-attestation.pdf" },
  { id: "D6", filename: "D6-government-record.pdf" },
  { id: "D7", filename: "D7-second-passport.png" },
  { id: "D8", filename: "D8-supporting-statement.txt" },
] as const

export type DemoFixtureId = (typeof DEMO_FIXTURE_FILES)[number]["id"]
