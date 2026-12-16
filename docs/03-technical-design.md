# IdentityGraph — Technical Design Document (TDD)

**Document status:** Hackathon implementation design  
**Version:** 1.0  
**Prepared:** 16 December 2026  
**Related:** [Project Overview](./01-project-overview.md) · [PRD](./02-product-requirements.md)

## 1. Purpose

This document describes a buildable architecture for the IdentityGraph hackathon MVP. It covers document ingestion, open-weight model inference through Fireworks Nexus, deterministic normalization, candidate matching, evidence-linked explanations, graph presentation, human review, persistence, testing, and operational safeguards.

The system is a synthetic-data decision-support prototype. It does not verify identity, determine legal status, make immigration decisions, or automatically merge records.

## 2. Architecture principles

1. **Explicit open model:** Pin a specific open-weight model ID. Do not use an automatic router or closed-model fallback.
2. **Model for interpretation; code for facts:** Use models for extraction and language interpretation. Use deterministic libraries for calendar conversion, normalization, comparison, IDs, and audit events.
3. **Source provenance is mandatory:** Every accepted extracted fact must point to a document and a source locator.
4. **No silent merge:** The system produces candidate links only. A reviewer must explicitly record a decision.
5. **Bounded parallelism:** Process documents concurrently with a fixed worker limit and retry policy.
6. **Fail locally:** A single document failure must not abort the entire case.
7. **Reproducible evaluation:** Version prompts, schemas, normalization rules, and ranking configuration.
8. **Demo-safe data:** Use synthetic documents only. Hosted inference is not equivalent to local or on-premise processing.

## 3. Proposed technology stack

The stack below prioritizes speed of implementation and a polished web demo. Equivalent tools may be substituted, but keep the responsibilities and interfaces stable.

| Layer | Recommended implementation | Purpose |
|---|---|---|
| Frontend | Next.js + React + TypeScript | Web app and server routes |
| UI | Tailwind CSS + shadcn/ui | Consistent components |
| Graph | React Flow (`@xyflow/react`) | Evidence graph and candidate edges |
| Validation | Zod | Runtime validation of API payloads and model responses |
| Persistence | Supabase Postgres | Cases, documents metadata, extracted facts, candidates, audit events |
| File storage | Supabase Storage private bucket | Synthetic demo documents |
| PDF text extraction | `pdfjs-dist` or server-side PDF parser | Text and page mapping for text PDFs |
| PDF rendering for VLM (optional) | `pdfjs-dist` canvas rendering or PyMuPDF service | Turn PDF pages into supported images |
| Image processing | Sharp (if needed) | Resize and compress synthetic document images |
| Inference | Fireworks Nexus via OpenAI-compatible Chat Completions API | Explicitly pinned open-weight model |
| Calendar conversion | A well-tested deterministic date/calendar library | Supported calendar conversions |
| Deployment | Vercel or equivalent | Demo hosting |

For a short build window, avoid introducing a separate queue service, microservices, vector database, or elaborate agent framework. A server-side job runner with bounded concurrency is sufficient for the fixture size.

## 4. High-level system architecture

```mermaid
flowchart TD
  A[Browser: Case workspace] --> B[Next.js API / Server Actions]
  B --> C[(Supabase Postgres)]
  B --> D[(Private file storage)]
  B --> E[Document ingestion]
  E --> F[Text extraction / PDF page rendering]
  F --> G[Bounded concurrent document workers]
  G --> H[Fireworks Nexus: pinned open-weight model]
  H --> I[Schema validation]
  I --> J[Fact and person-mention store]
  J --> K[Deterministic normalization]
  K --> L[Candidate generation and ranking]
  L --> M[Evidence comparison and conflict engine]
  M --> N[Model-grounded explanation]
  N --> O[Explanation citation validation]
  O --> C
  C --> P[Graph and evidence panel]
  P --> Q[Human review action]
  Q --> R[Append-only audit events]
  R --> C
```

### Trust boundaries

- The browser is untrusted. It must not receive the Fireworks API key or privileged storage credentials.
- The application server validates all uploaded files and all model outputs.
- Fireworks receives only the synthetic demo content in this MVP.
- Model output is untrusted input. It must never be executed as code or treated as an instruction to the application.
- The database stores original values and generated interpretations separately.

## 5. Runtime configuration

Use environment variables; never commit credentials.

```dotenv
# Fireworks inference
FIREWORKS_API_KEY=fw_replace_me
FIREWORKS_BASE_URL=https://api.fireworks.ai/inference/v1
FIREWORKS_MODEL_ID=accounts/fireworks/models/glm-5p3-flash

# Application
NEXT_PUBLIC_APP_ENV=demo
NEXT_PUBLIC_SYNTHETIC_DATA_ONLY=true

# Supabase (server-side values)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=replace_me
SUPABASE_ANON_KEY=replace_me

# Processing controls
MAX_DOCUMENTS_PER_CASE=12
MAX_FILE_SIZE_MB=10
MAX_PAGES_PER_DOCUMENT=3
MAX_CONCURRENT_DOCUMENTS=4
MODEL_REQUEST_TIMEOUT_MS=60000
MODEL_MAX_RETRIES=2
```

**Important configuration notes**

- `FIREWORKS_MODEL_ID` is an explicit model identifier, not `auto`. The model ID above reflects the previously researched candidate; re-check availability, exact identifier, vision support, license, and account access before implementation/submission.
- The hackathon's open-weight-only requirement must be checked against the exact model artifact and inference route. Do not assume that an “open” label alone is sufficient.
- If the selected model cannot reliably handle image inputs, use text-based PDF extraction for the MVP and keep image support behind a feature flag.
- Never expose `FIREWORKS_API_KEY` or the Supabase service-role key through `NEXT_PUBLIC_*` variables.

## 6. Core data model

Use UUIDs for primary keys. Timestamps are UTC. JSON fields should be schema-versioned where practical.

### 6.1 `cases`

| Field | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| title | text | User-entered case label; synthetic only |
| description | text nullable | No real personal data in demo |
| status | enum | `draft`, `processing`, `review`, `completed`, `failed` |
| is_synthetic | boolean | Must be true in hackathon demo |
| created_at | timestamptz | UTC |
| updated_at | timestamptz | UTC |

### 6.2 `documents`

| Field | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| case_id | uuid | Foreign key to cases |
| filename | text | Original display filename |
| mime_type | text | Validated MIME type |
| storage_path | text | Private storage path |
| file_sha256 | text | Duplicate detection and integrity |
| page_count | integer nullable | Parsed page count |
| status | enum | `queued`, `processing`, `completed`, `failed`, `needs_review` |
| error_code | text nullable | Machine-readable error |
| extraction_run_id | uuid nullable | Link to processing run |
| created_at | timestamptz | UTC |

### 6.3 `processing_runs`

| Field | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| case_id | uuid | Case being processed |
| model_id | text | Explicit pinned model ID |
| prompt_version | text | For reproducibility |
| schema_version | text | For reproducibility |
| normalization_version | text | For reproducibility |
| ranking_version | text | For reproducibility |
| concurrency_limit | integer | e.g. 4 |
| mode | enum | `sequential`, `concurrent` |
| status | enum | `queued`, `running`, `completed`, `partial`, `failed` |
| started_at | timestamptz nullable | UTC |
| completed_at | timestamptz nullable | UTC |
| duration_ms | integer nullable | End-to-end duration |
| metadata | jsonb | Token usage, aggregate metrics, provider request IDs |

### 6.4 `person_mentions`

A person mention is a person-like entity described in one source record. It is **not** a verified person.

| Field | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| document_id | uuid | Source document |
| mention_key | text | Stable key within extraction result |
| role_in_document | text nullable | e.g. applicant, parent, spouse, witness |
| display_name | text nullable | Display value extracted from source |
| extraction_status | enum | `complete`, `partial`, `ambiguous` |
| created_at | timestamptz | UTC |

### 6.5 `attribute_facts`

| Field | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| person_mention_id | uuid | Mention this fact belongs to |
| attribute_type | enum | `name`, `alias`, `dob`, `document_id`, `place`, `relationship`, `other` |
| raw_value | text | Preserve as extracted/transcribed |
| normalized_value | text nullable | Deterministically normalized representation |
| normalization_method | text nullable | Method and version |
| calendar_system | text nullable | Only where relevant and known |
| source_page | integer nullable | 1-based page number |
| source_quote | text nullable | Exact or best-effort short excerpt |
| source_locator_status | enum | `verified`, `approximate`, `unavailable` |
| ambiguity_status | enum | `none`, `ambiguous`, `partial`, `not_found` |
| extraction_model_id | text | Model used |
| created_at | timestamptz | UTC |

### 6.6 `candidate_matches`

| Field | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| case_id | uuid | Case |
| mention_a_id | uuid | First mention |
| mention_b_id | uuid | Second mention |
| ranking_score | numeric | Prioritization score, not probability |
| ranking_breakdown | jsonb | Feature scores and available weights |
| review_status | enum | `needs_review`, `accepted_by_reviewer`, `rejected_by_reviewer`, `deferred` |
| conflict_count | integer | Number of explicit conflict states |
| explanation | text nullable | Validated model-generated explanation |
| explanation_fact_ids | uuid[] | Existing fact IDs cited by explanation |
| explanation_status | enum | `valid`, `rejected`, `not_generated` |
| created_at | timestamptz | UTC |
| updated_at | timestamptz | UTC |

### 6.7 `match_evidence`

| Field | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| candidate_match_id | uuid | Candidate link |
| attribute_type | text | Compared attribute |
| fact_a_id | uuid nullable | Fact from mention A |
| fact_b_id | uuid nullable | Fact from mention B |
| comparison_status | enum | `agree`, `possible_equivalent`, `conflict`, `missing`, `not_comparable` |
| comparison_method | text | e.g. exact, normalized, calendar-converted, fuzzy-name |
| details | jsonb | Machine-readable comparison detail |

### 6.8 `review_events`

| Field | Type | Notes |
|---|---|---|
| id | uuid | Append-only event ID |
| candidate_match_id | uuid | Candidate reviewed |
| actor_id | text | Authenticated user or demo actor |
| action | enum | `accepted`, `rejected`, `deferred`, `reopened` |
| note | text nullable | Optional reviewer rationale |
| previous_status | text | State before action |
| new_status | text | State after action |
| created_at | timestamptz | UTC |

## 7. Model integration through Fireworks Nexus

### 7.1 Inference approach

Use the OpenAI-compatible Fireworks Chat Completions API with the Fireworks Nexus inference endpoint. Keep the provider interaction behind a single server-side adapter so the application can record model IDs and timings and can be tested with mocked responses.

The adapter should:

1. Read the API key and explicit model ID from server-side environment variables.
2. Build a request with a fixed system prompt and versioned user prompt.
3. Ask for JSON matching a defined schema.
4. Set conservative output-token and timeout limits.
5. Parse and validate the response using Zod or equivalent.
6. Record duration, usage metadata, finish reason, and provider request ID where available.
7. Reject truncated, malformed, or unsupported results.

Official reference documentation to confirm during implementation:

- [Fireworks Nexus APIs and SDKs](https://docs.fireworks.ai/nexus/apis-and-sdks)
- [OpenAI compatibility](https://docs.fireworks.ai/tools-sdks/openai-compatibility)
- [Chat Completions API reference](https://docs.fireworks.ai/api-reference/post-chatcompletions)
- [Structured outputs](https://docs.fireworks.ai/structured-responses/structured-response-formatting)
- [Vision-language model guide](https://docs.fireworks.ai/guides/querying-vision-language-models)

### 7.2 Model tasks

**Task A — Document extraction**

Input: one document's extracted text and/or rendered page images, plus document ID and permitted attribute list.

Output: person mentions and facts with raw values, source page, source quote, ambiguity status, and explicit relationship descriptions.

**Task B — Ambiguous-name interpretation (optional P1)**

Input: two or more name facts and relevant context.

Output: possible equivalence explanation and ambiguity notes. This output is advisory and cannot change raw or normalized values.

**Task C — Candidate explanation**

Input: a candidate pair, deterministic comparison states, source fact IDs, and source excerpts.

Output: short explanation limited to supplied facts, including supporting evidence, conflicts, and unresolved questions.

Avoid asking the model to calculate calendar conversions, decide a final identity, or invent confidence percentages.

### 7.3 Extraction JSON contract

Illustrative shape (validate with a runtime schema; this is not a literal API response):

```json
{
  "document_id": "uuid",
  "people": [
    {
      "mention_key": "p1",
      "role_in_document": "applicant",
      "display_name": "Maryam Rahimi",
      "extraction_status": "complete",
      "facts": [
        {
          "attribute_type": "name",
          "raw_value": "Maryam Rahimi",
          "source_page": 1,
          "source_quote": "Name: Maryam Rahimi",
          "source_locator_status": "verified",
          "ambiguity_status": "none"
        },
        {
          "attribute_type": "dob",
          "raw_value": "01 Farvardin 1369",
          "source_page": 1,
          "source_quote": "Date of birth: 01 Farvardin 1369",
          "source_locator_status": "verified",
          "ambiguity_status": "none"
        }
      ]
    }
  ]
}
```

Rules:
- The model must not invent absent values. Use an explicit missing/ambiguous state.
- A fact must cite the source page and a source excerpt, when available.
- Do not ask the model to fabricate OCR offsets or bounding boxes.
- Keep the exact raw value separate from any normalized value.
- Validate document IDs, allowed enum values, string lengths, array limits, and page ranges server-side.

### 7.4 Explanation JSON contract

```json
{
  "summary": "These mentions are a plausible candidate match, but require review.",
  "supporting_fact_ids": ["fact-uuid-1", "fact-uuid-2"],
  "conflicting_fact_ids": ["fact-uuid-3"],
  "unresolved_questions": ["The previous application has a different birth date."],
  "explanation": "The names are similar after the configured normalization. The dates require review because one source is partial and another is a conflicting value."
}
```

Server validation must ensure every cited fact ID belongs to the candidate pair or its permitted context. If a citation is invalid, do not display the explanation as evidence-backed.

### 7.5 Concurrency strategy

For a case with eight documents:

- Create one task per document.
- Use a bounded worker pool, default concurrency 4.
- Give each task an independent timeout and retry count.
- Apply exponential backoff with jitter for transient rate limits and server errors.
- Do not retry validation errors or unsupported file errors indefinitely.
- Persist each document result as it completes.
- Continue when one document fails; mark the processing run `partial` if appropriate.
- Make retries idempotent by tying outputs to document ID, file hash, prompt version, schema version, and model ID.

Pseudo-code:

```ts
const results = await mapWithConcurrency(
  documents,
  MAX_CONCURRENT_DOCUMENTS,
  async (document) => {
    try {
      const input = await prepareDocumentInput(document);
      const raw = await inference.extract(input);
      const parsed = ExtractionSchema.parse(raw);
      await persistExtraction(document.id, parsed, runConfig);
      return { documentId: document.id, status: "completed" as const };
    } catch (error) {
      await markDocumentFailed(document.id, classifyError(error));
      return { documentId: document.id, status: "failed" as const };
    }
  }
);
```

Implement `mapWithConcurrency` with a tested utility or a small worker-pool function. Do not launch an unbounded `Promise.all` over user-supplied documents.

### 7.6 Sequential versus concurrent benchmark

To support the hackathon story, run the same fixed fixture in two modes:

- Sequential: process documents one at a time.
- Concurrent: process documents with the configured bounded worker pool.

Record end-to-end elapsed time and per-document durations. Use the same model ID, prompts, document content, and output limits. Report actual observed results, not a predicted speedup. Note that provider-side queueing, rate limits, and network latency affect the outcome.

## 8. Document ingestion and source provenance

### 8.1 File validation

- Validate MIME type using file signatures where possible, not just extension.
- Enforce document count, file size, and page limits.
- Generate a SHA-256 hash for duplicate detection and integrity.
- Store files in a private bucket.
- Never execute uploaded content.

### 8.2 Text-first ingestion

Recommended MVP path:

1. Extract text from text-based PDF or TXT.
2. Preserve page boundaries when available.
3. Pass page text to the model with explicit document ID and page labels.
4. Require source excerpts in the extraction output.

### 8.3 Optional image path

If image or scanned-PDF support is included:

1. Render only the relevant page(s) to PNG/JPEG at a constrained resolution.
2. Keep total encoded image payload below the current provider limit.
3. Send the image with the text instruction using the selected model's documented image format.
4. Require page number and quoted/transcribed evidence, but do not pretend the model's quote provides a precise bounding box.
5. Mark source location as approximate where exact text position cannot be verified.

For a five-day MVP, prioritize text PDFs and known fixture formats over general OCR and handwriting support.

### 8.4 Provenance rules

A fact is evidence-grade for the MVP only when it has:

- A valid document ID.
- A valid source page or an explicitly supported text-source locator.
- A source excerpt.
- A raw value.

If one of these is missing, mark the fact incomplete and do not use it as strong evidence in ranking.

## 9. Normalization design

Normalization must be deterministic, versioned, and non-destructive.

### 9.1 Names

For each name fact, preserve:
- Original string.
- Unicode-normalized form.
- Case-folded comparison form.
- Configured punctuation/whitespace-normalized form.
- Optional transliteration variants with language/script/method metadata.

Do not collapse different spellings into a single authoritative name. A transliteration match is a comparison signal, not proof of identity.

### 9.2 Dates

Represent dates as structured values:

```ts
type ParsedDate = {
  raw: string;
  calendarSystem: "gregorian" | "jalali" | "unknown";
  year?: number;
  month?: number;
  day?: number;
  isoDate?: string; // only when deterministic conversion succeeds
  precision: "year" | "month" | "day" | "unknown";
  conversionMethod?: string;
  conversionVersion?: string;
  status: "parsed" | "ambiguous" | "unsupported" | "invalid";
};
```

Rules:
- Convert only explicitly supported calendar systems.
- Use a maintained deterministic date library and lock its version.
- Test every demo conversion pair independently.
- Do not infer missing date components.
- If calendar system is unclear, do not guess based on the number alone.
- Do not equate dates when precision differs unless a clearly defined comparison rule says they are compatible; show the precision difference.

### 9.3 Identifiers and places

- Preserve identifier type and raw formatting.
- Compare identifiers only when their types are known to be comparable.
- Do not treat different document numbers as a contradiction unless they represent the same identifier type and context.
- Place normalization can be deferred or limited to exact matching in the MVP.

## 10. Candidate generation and ranking

### 10.1 Unit of comparison

Compare person mentions from different source documents. Do not compare a document to a person as if they were the same entity. Exclude a mention pair from self-comparison.

### 10.2 Candidate generation

Use inexpensive deterministic blocking to avoid comparing every possible pair in larger cases. For the eight-document demo, compare all eligible cross-document mention pairs, subject to a maximum pair count.

Potential blocking signals:
- Any overlapping normalized name token.
- A supported transliteration candidate.
- Compatible or equivalent date of birth.
- Matching document identifier where identifier type and context agree.
- Shared explicit relationship context.

Blocking should be permissive enough not to exclude plausible transliteration or calendar cases. The synthetic case is small, so all-pairs comparison is acceptable for MVP.

### 10.3 Attribute comparison states

For every comparable attribute, assign one of:

- `agree`
- `possible_equivalent`
- `conflict`
- `missing`
- `not_comparable`

Each result includes the fact IDs, comparison method, and a short machine-readable reason.

### 10.4 Ranking score

Use a transparent ranking score for prioritizing manual review. It is not a calibrated probability and must never be labelled as identity confidence.

Suggested initial feature weights (tune only against the synthetic answer key):

| Signal | Maximum points |
|---|---:|
| Name agreement / supported variant | 35 |
| Date-of-birth agreement after deterministic conversion | 30 |
| Comparable identifier agreement | 20 |
| Place agreement | 10 |
| Relationship consistency | 5 |
| **Total** | **100** |

Implementation rules:
- Only score attributes that are available and comparable; renormalize across available weights or explicitly report coverage.
- Missing data contributes no positive points and is not automatically a conflict.
- A hard explicit conflict is separately surfaced and may trigger a review-priority flag.
- A name-only match cannot be presented as strong evidence.
- Keep score breakdown in the database and UI.
- Version the scoring configuration.

Suggested review labels:
- `high_support_needs_review`
- `mixed_evidence_needs_review`
- `insufficient_evidence`
- `conflicting_evidence`

These labels describe the evidence state; they do not declare identity.

## 11. Explanation generation and grounding

The explanation model receives only:
- Candidate mention IDs.
- Existing fact IDs and their source excerpts.
- Deterministic comparison states.
- Normalization notes that are safe to disclose.
- A fixed instruction to state uncertainty and avoid legal conclusions.

The explanation model must not:
- Create new facts.
- Infer a legal outcome.
- Introduce unsupplied country-specific rules.
- Claim identity is verified.
- Convert a model-estimated confidence into a probability.

After inference:
1. Parse the explanation JSON.
2. Validate every referenced fact ID.
3. Confirm cited facts belong to the candidate pair or approved context.
4. Reject unsupported source references.
5. Display the explanation as “AI-generated summary” with evidence links.

If explanation generation fails, display deterministic comparison results without an AI explanation. The graph must still work.

## 12. API design

API paths are illustrative; use the application's chosen routing convention.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/cases` | Create a case |
| GET | `/api/cases` | List cases |
| GET | `/api/cases/:caseId` | Get case summary |
| POST | `/api/cases/:caseId/documents` | Upload a document |
| DELETE | `/api/cases/:caseId/documents/:documentId` | Remove a document before processing |
| POST | `/api/cases/:caseId/process` | Start a processing run |
| GET | `/api/runs/:runId` | Get run and per-document status |
| GET | `/api/cases/:caseId/mentions` | List extracted person mentions and facts |
| GET | `/api/cases/:caseId/candidates` | List candidate matches and evidence |
| POST | `/api/candidates/:candidateId/review` | Accept, reject, or defer a candidate |
| GET | `/api/cases/:caseId/audit` | Read audit history |
| GET | `/api/cases/:caseId/export` | Optional JSON/Markdown export |

### Example process request

```json
{
  "mode": "concurrent",
  "force_reprocess": false
}
```

### Example review request

```json
{
  "action": "deferred",
  "note": "The source records do not establish whether these dates refer to the same event."
}
```

Server-side validation must enforce allowed actions and current candidate state. Review events are append-only.

## 13. Frontend design

### 13.1 Case workspace layout

Recommended desktop layout:

- Left rail: case navigation and document list.
- Main canvas: evidence graph with status filters.
- Right panel: selected candidate details and evidence comparison.
- Optional bottom/secondary tab: processing and audit timeline.

### 13.2 Graph entities

**Node types**
- Document node.
- Person-mention node.

**Edge types**
- Candidate match edge between two person mentions.
- Optional source relation from mention to document if not already represented through grouping.

**Edge states**
- Needs review.
- Accepted by reviewer.
- Rejected by reviewer.
- Deferred.

A node or edge must never be labelled “verified identity.” Use a tooltip or graph legend explaining that edges are hypotheses until reviewed.

### 13.3 Candidate detail panel

Display:
- Both source documents and mention roles.
- Raw and normalized values side by side.
- Attribute comparison state.
- Source quote and page reference for each fact.
- Ranking score and feature breakdown.
- Conflicting evidence and missing information.
- AI-generated explanation, clearly labelled.
- Accept, reject, and defer controls.

Use text labels and icons alongside color. A color-only state is insufficient.

## 14. Security, privacy, and safety

This section is mandatory even for the demo.

### Hackathon mode

- Use synthetic data only.
- Display a visible “Synthetic data demo — do not upload real client records” notice.
- Send only demo content to hosted inference.
- Keep API credentials on the server.
- Use private storage and signed access where applicable.
- Avoid logging full document text or secrets.
- Provide a way to delete the synthetic demo case and its files.

### Future production requirements

Before any real client deployment, the product would need a dedicated privacy, security, legal, and operational review. At minimum, evaluate:
- Lawful basis, consent, and permitted purpose for processing.
- Data residency and cross-border transfer rules.
- Vendor data processing terms and retention configuration.
- Encryption in transit and at rest.
- Role-based access and organization isolation.
- Auditability and access monitoring.
- Retention and deletion policies, including backups.
- Incident response and breach notification processes.
- Human review standards and procedures for correcting source data.

Do not describe hosted Fireworks inference as on-device, local, or automatically private.

## 15. Error handling and resilience

| Failure | Handling |
|---|---|
| Unsupported file | Reject upload with supported formats |
| Corrupt PDF | Mark document failed and allow replacement |
| Empty text extraction | Offer image rendering only if implemented; otherwise mark unsupported |
| Provider timeout | Retry with bounded backoff, then mark document failed |
| Rate limit | Respect retry information where available; reduce concurrency if necessary |
| Invalid JSON | Reject result and retry once with a constrained repair prompt if safe |
| Schema failure | Do not persist as a valid extraction; record validation error |
| Missing source excerpt | Store as incomplete; do not use as strong evidence |
| Explanation cites unknown fact | Reject explanation; show deterministic comparison only |
| Database write failure | Keep run state recoverable; do not mark the document complete prematurely |
| One document fails | Continue processing the remaining documents |

## 16. Testing strategy

### Unit tests

- Unicode and name normalization.
- Transliteration candidate handling.
- Calendar conversion fixtures.
- Partial date comparisons.
- Identifier comparability rules.
- Attribute comparison states.
- Ranking-score computation and score coverage.
- Explanation fact-ID validation.
- Review-state transition validation.

### Integration tests

- Upload → extract → validate → persist.
- Concurrent worker pool respects the concurrency limit.
- One failed document does not abort other documents.
- Retry does not duplicate persisted facts.
- Candidate generation and evidence creation.
- Review action creates an audit event.

### End-to-end tests

1. Create demo case.
2. Upload all eight synthetic records.
3. Run concurrent analysis.
4. Inspect a correct candidate link.
5. Inspect and reject the lookalike candidate.
6. Defer the ambiguous relationship.
7. Confirm audit history.
8. Confirm raw source values remain visible.

### Evaluation tests

Compare the generated output to the human-authored answer key. Report:
- Attribute extraction precision/recall.
- Valid provenance rate.
- True candidate-link recall.
- Candidate-link precision.
- False-positive rate for the lookalike record.
- Correct conflict detection.
- Correct unresolved handling.
- Sequential and concurrent latency.

The answer key must not be included in model prompts or application runtime data.

## 17. Implementation plan

A five-day schedule is a planning aid, not a promise. Prioritize end-to-end reliability over adding every feature.

### Phase 1 — Fixture and foundations

- Write eight synthetic source documents and answer key.
- Create database schema and case/document upload path.
- Implement source document viewer or text excerpt viewer.

### Phase 2 — Extraction and provenance

- Add Fireworks Nexus adapter with a pinned open-weight model.
- Define extraction prompt and JSON schema.
- Add bounded concurrent worker pool.
- Validate and persist facts and source references.

### Phase 3 — Normalization and reconciliation

- Implement supported date conversion and name normalization.
- Implement candidate generation and attribute comparison states.
- Implement ranking score and transparent breakdown.

### Phase 4 — Explanation, graph, and review

- Generate grounded explanation and validate fact references.
- Build graph and candidate detail panel.
- Implement accept/reject/defer and append-only audit events.

### Phase 5 — Evaluation and demo polish

- Run the fixed answer-key tests.
- Benchmark sequential vs concurrent processing.
- Fix false matches and missing provenance before adding visual polish.
- Record a short demo with limitations stated clearly.

## 18. Demo narrative

A two-minute demonstration can follow this sequence:

1. **Problem (15 seconds):** “One case, eight records, inconsistent names and dates. A document extractor alone cannot reconcile them.”
2. **Input (15 seconds):** Upload or open the preloaded synthetic case.
3. **Model contribution (20 seconds):** Show concurrent open-weight extraction and per-document results.
4. **Reconciliation (30 seconds):** Show a candidate link with transliteration/date evidence and the exact source excerpts.
5. **Safety (20 seconds):** Show the lookalike record with conflicts and reject or defer it instead of silently merging.
6. **Auditability (15 seconds):** Show the review event and source-linked evidence graph.
7. **Close (5 seconds):** “IdentityGraph turns inconsistent records into reviewable evidence—not automated identity decisions.”

## 19. Build risks and scope controls

| Risk | Control |
|---|---|
| Too much time spent on OCR | Start with text-based PDFs/TXT; support images only if core path is stable |
| Model output inconsistent | Pin model, temperature, prompt, schema; use fixtures and validation |
| Too many candidate pairs | Limit document count and mention count; use all-pairs only for small fixture |
| Name matching becomes overconfident | Keep raw values; use possible-equivalent state; require other evidence |
| Calendar scope explodes | Support one known alternate calendar used by the fixture |
| Graph takes too long | Build the evidence table/detail panel first; graph can be a compact React Flow view |
| Judges question model necessity | Show extraction of varied evidence, ambiguity interpretation, grounded explanation, and measured concurrency |
| Judges question open-weight compliance | Pin and disclose exact model ID, license evidence, and inference path; avoid automatic routing |

## 20. Definition of done

The hackathon MVP is done when:

- [ ] An eight-document synthetic case can be processed end to end.
- [ ] Every accepted fact retains raw value and source evidence.
- [ ] At least one tested calendar conversion and several name variants are handled.
- [ ] A plausible lookalike record is surfaced as a conflict and not automatically linked.
- [ ] Candidate ranking is deterministic, transparent, and not called identity confidence.
- [ ] The graph and comparison panel show candidate links and source evidence.
- [ ] Human accept/reject/defer actions are recorded in an append-only audit trail.
- [ ] One document can fail without aborting the case.
- [ ] The selected open-weight model is explicitly pinned through Nexus with no closed fallback.
- [ ] Sequential and concurrent benchmarks are recorded on the same fixture set.
- [ ] The app clearly warns against uploading real client records.
- [ ] A judge can understand the use case and limitations from the demo alone.

## Appendix A — Prompting guardrails

Recommended extraction system instruction:

> Extract only identity information explicitly present in the supplied document. Do not infer missing values. Preserve each raw value exactly as written. For every fact, provide the page number and a short source excerpt that supports it. Mark uncertainty or ambiguity explicitly. Do not decide whether two people are the same person. Return only the requested JSON structure.

Recommended explanation system instruction:

> Explain the supplied candidate comparison using only the provided facts, comparison states, and source excerpts. Do not add facts or legal interpretations. Do not claim that identity is verified. Distinguish supporting evidence, conflicts, and missing information. Cite only supplied fact IDs. If evidence is insufficient or contradictory, say so plainly. Return only the requested JSON structure.

## Appendix B — Suggested repository layout

```text
identitygraph/
├── app/
│   ├── (dashboard)/
│   │   ├── cases/
│   │   └── review/
│   └── api/
│       ├── cases/
│       ├── documents/
│       ├── process/
│       └── candidates/
├── components/
│   ├── case/
│   ├── graph/
│   ├── evidence/
│   └── review/
├── lib/
│   ├── inference/
│   │   ├── fireworks-client.ts
│   │   ├── prompts.ts
│   │   └── schemas.ts
│   ├── ingestion/
│   ├── normalization/
│   ├── reconciliation/
│   ├── audit/
│   └── validation/
├── fixtures/
│   ├── synthetic-case/
│   └── answer-key.json
├── supabase/
│   └── migrations/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── .env.example
└── README.md
```

Keep `answer-key.json` out of production prompts and remove it from any public demo deployment if it would reveal the expected output before the user runs the case.
