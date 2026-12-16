# IdentityGraph — Product Requirements Document (PRD)

**Document status:** Hackathon MVP specification  
**Version:** 1.0  
**Prepared:** 16 December 2026  
**Owner:** IdentityGraph project team  
**Related:** [Project Overview](./01-project-overview.md) · [Technical Design](./03-technical-design.md)

## 1. Product summary

IdentityGraph is an evidence-first identity reconciliation workspace for immigration caseworkers. It analyzes a small packet of documents, extracts identity mentions and source evidence, normalizes supported values, ranks candidate relationships, surfaces contradictions, and lets a human reviewer accept, reject, or defer each candidate link.

The hackathon MVP uses synthetic data only. It is a decision-support prototype, not an identity-verification service or legal product.

## 2. Problem statement

Identity facts can vary across records because of transliteration, name-order differences, calendar systems, incomplete fields, transcription errors, or genuine differences between people. Document extraction alone does not resolve whether two mentions refer to the same person or explain why evidence conflicts.

A reviewer needs a traceable way to compare records, inspect the source evidence, understand uncertainty, and record a decision without losing the original information.

## 3. Goals and non-goals

### Goals

- Convert a small document packet into structured identity mentions.
- Preserve the original text or image location for each extracted fact.
- Normalize a deliberately limited set of values without overwriting originals.
- Generate and rank candidate links between identity mentions.
- Explain agreements and conflicts using evidence references.
- Visualize candidate links and unresolved conflicts.
- Keep a human reviewer in control of every relationship decision.
- Demonstrate the value of concurrent open-weight model inference through Nexus.

### Non-goals

- Verify real-world identity or determine that a person is who a document claims.
- Provide immigration or legal advice.
- Determine eligibility, risk, fraud, credibility, or case outcome.
- Automatically merge records, create an authoritative person identity, or submit applications.
- Replace a case-management system.
- Support all document languages, scripts, date systems, handwriting, or legal regimes.
- Process production client data in the hackathon prototype.

## 4. Users and permissions

### Primary user: caseworker / case assistant

Needs to inspect a packet, understand possible matches, and resolve or escalate discrepancies.

### Reviewer: supervising attorney / authorized reviewer

May inspect the same evidence and review the caseworker's decisions. For the hackathon MVP, a separate role system is optional; a single demo-user role is acceptable.

### System operator

Configures the selected open-weight model, allowed document formats, processing limits, and demo dataset.

### MVP permission model

- Any signed-in demo user can create and process a synthetic case.
- Only a user action can accept, reject, or defer a match hypothesis.
- System-generated results are always provisional.
- The MVP must not expose a “verified identity” state.

## 5. Primary user journey

1. User opens IdentityGraph and creates a new case.
2. User uploads 6–12 synthetic documents.
3. User reviews the document list and starts analysis.
4. IdentityGraph processes documents concurrently and displays per-document progress.
5. IdentityGraph shows extracted identity mentions and their source references.
6. The reconciliation engine generates candidate links and attribute comparisons.
7. User opens the evidence graph and selects a candidate link.
8. A detail panel shows supporting evidence, conflicts, missing values, normalization notes, and the original source.
9. User accepts, rejects, or leaves the link unresolved, optionally adding a note.
10. The case audit log records the action, reviewer, timestamp, and reason.

## 6. Functional requirements

Priority definitions: **P0** = required for a successful MVP; **P1** = desirable if time permits; **P2** = future.

### FR-01 — Case creation (P0)

The system shall allow the user to create a case with a title and optional non-sensitive description.

**Acceptance criteria**
- A new case receives a unique ID.
- The case appears in the user's case list.
- The UI labels the workspace as a synthetic/demo environment.

### FR-02 — Document upload (P0)

The system shall accept a bounded set of supported files for one case.

**MVP constraints**
- Target 6–12 documents per case.
- Support text-based PDF and/or TXT plus PNG/JPG if image extraction is implemented.
- Enforce a per-file size limit and a maximum page count configurable by the developer.
- Reject unsupported types with a clear message.
- Do not accept ZIP archives or executable files.

**Acceptance criteria**
- Each file is assigned a document ID and stored against the case.
- The UI shows filename, type, page count where available, upload status, and processing status.
- Duplicate uploads are detected by file hash or clearly identified as separate uploads.

### FR-03 — Document extraction (P0)

The system shall extract person mentions and relevant identity attributes from each document using an explicitly configured open-weight model through Fireworks Nexus.

**Supported attribute types**
- Full name and name components.
- Alias / alternate spelling.
- Date of birth, including partial or ambiguous date values.
- Document identifier and identifier type.
- Place of birth or relevant location.
- Basic family relationship (for example parent, spouse, child, sibling) when explicitly stated.

**Required provenance per fact**
- Source document ID.
- Page number when available.
- Original quoted text or extracted source excerpt.
- Raw value exactly as found or transcribed.
- Attribute type.
- Extraction status / ambiguity marker.

**Acceptance criteria**
- Model response must conform to a validated JSON schema before ingestion.
- An attribute without a source excerpt or source locator is not displayed as an evidence-backed fact.
- The system distinguishes “not found” from “model could not determine.”
- Extraction failure on one document does not fail the entire case.
- The user can inspect the extracted facts before or alongside reconciliation results.

### FR-04 — Deterministic normalization (P0)

The system shall preserve raw values and create normalized representations for supported cases.

**MVP normalization**
- Unicode normalization and whitespace cleanup.
- Case folding for matching purposes while preserving display text.
- Configured punctuation and diacritic handling.
- Explicitly supported name-order and transliteration variants, without asserting equivalence.
- Deterministic conversion for the specific non-Gregorian calendar used in the synthetic case, using a tested library.
- Partial dates remain partial; the system must not infer missing day/month values.

**Acceptance criteria**
- Raw values are immutable.
- Normalized values record the normalization method and version.
- Unsupported or ambiguous calendar values are marked “not normalized” rather than guessed.
- A calendar conversion can be reproduced in unit tests with known input/output pairs.

### FR-05 — Candidate match generation (P0)

The system shall create candidate pairings between person mentions found in different documents.

**Acceptance criteria**
- Candidate pairs are generated from comparable mentions, not directly declared as verified people.
- Candidate records include the compared mention IDs and attribute-level results.
- Candidate generation is deterministic for the same extracted facts and configuration.
- The system retains non-matching and unresolved candidates for evaluation where relevant.
- A similar name alone cannot produce a “strong supporting evidence” status.

### FR-06 — Evidence comparison and ranking (P0)

For each candidate pair, the system shall compare available attributes and calculate a ranking score.

**Attribute states**
- `agree`: values match under the approved normalization rules.
- `possible_equivalent`: values may be equivalent, but require review (for example a plausible transliteration relationship).
- `conflict`: comparable values disagree.
- `missing`: one or both records do not contain the attribute.
- `not_comparable`: values cannot safely be compared.

**Ranking principles**
- A score is a prioritization score, not a probability that two mentions belong to the same person.
- Missing attributes are not treated as contradictions.
- Explicit conflicts remain visible even if the aggregate score is high.
- The model may propose explanatory text but must not override deterministic comparison results.

**Acceptance criteria**
- The UI labels the number as “Match ranking score” or “Priority score,” never “identity confidence.”
- Every score can be traced to the comparison features and scoring configuration.
- Conflict flags are displayed separately from the ranking score.

### FR-07 — Evidence-grounded explanation (P0)

The system shall generate a concise explanation of why a candidate link is supported, uncertain, or contradicted.

**Acceptance criteria**
- Explanation references only existing fact IDs and evidence references supplied to the model.
- The application validates that cited fact IDs exist.
- Unsupported claims are removed or the explanation is downgraded to a generic review note.
- The UI distinguishes a model-generated explanation from deterministic findings.
- The model is instructed to say when the evidence is insufficient.

### FR-08 — Evidence graph (P0)

The system shall present document/person-mention nodes and candidate-match edges.

**Acceptance criteria**
- Nodes represent source records or extracted person mentions, not verified people.
- Edges show candidate relationships and their review status.
- Conflicts and unresolved links are visually distinguishable.
- Selecting an edge opens the comparison panel.
- The user can navigate from a fact to its source document and page/excerpt.
- The graph must not visually imply that provisional candidates are confirmed identities.

### FR-09 — Human review actions (P0)

The user shall be able to accept, reject, or defer each candidate link.

**Acceptance criteria**
- Accept, reject, and defer are explicit user actions.
- Each action records reviewer ID or demo-user ID, timestamp, prior state, new state, and optional note.
- A rejected or deferred link remains inspectable.
- Accepting a link records a human-approved relationship between mentions; it does not create a legally verified identity.
- The UI makes this distinction visible.

### FR-10 — Audit trail (P0)

The system shall keep a chronological audit history for extraction runs and review actions.

**Acceptance criteria**
- The user can inspect when analysis ran and which model/configuration was used.
- Every review decision is recorded and not overwritten silently.
- If a decision is changed, a new event is appended.

### FR-11 — Processing progress and failures (P0)

The system shall display processing states for each document and the overall case.

**Acceptance criteria**
- States include queued, processing, completed, failed, and needs review.
- A failed document can be retried without reprocessing successful documents, unless the user explicitly starts a new run.
- Rate limits, timeouts, malformed model output, and unsupported files produce actionable errors.

### FR-12 — Model and latency transparency (P0)

The system shall record the model ID, request duration, token usage when available, concurrency limit, and run ID.

**Acceptance criteria**
- The UI or technical report identifies the open-weight model used.
- There is no automatic fallback to a closed model.
- A benchmark can compare sequential and concurrent processing on the same fixture set.

### FR-13 — Export (P1)

The system may export a JSON or Markdown evidence summary containing facts, candidate links, conflicts, review decisions, and source references.

**Acceptance criteria**
- Export preserves provisional status and limitations.
- Export includes a synthetic-data/demo disclaimer.
- Export does not claim identity verification.

## 7. UX requirements

### Main screens

1. **Case list:** demo cases, processing state, last updated.
2. **Case upload:** file picker, upload constraints, synthetic-data warning.
3. **Processing view:** per-document state, progress, elapsed time, and retry actions.
4. **Evidence graph:** nodes, edges, status filters, and selected candidate detail.
5. **Candidate detail panel:** side-by-side facts, agreement/conflict table, source excerpts, explanation, score breakdown, and review controls.
6. **Audit timeline:** extraction run and reviewer decisions.

### Visual hierarchy

- Keep the graph readable and secondary to the evidence panel when space is limited.
- Use explicit labels and icons in addition to color; do not depend on color alone.
- Distinguish source facts, normalized values, deterministic comparisons, and model explanations.
- Avoid displaying a single overall “identity confidence” percentage.
- Make “Needs human review” prominent where conflicts exist.

### Accessibility and usability

- Keyboard-accessible review actions.
- Clear focus states and semantic labels.
- Responsive layout suitable for laptop-width demos.
- Source excerpts should be readable without opening a separate viewer where possible.

## 8. Data and content requirements

### Synthetic case requirements

The demo packet shall contain eight fictional records and an answer key. It must include:

- Three or four variants of one fictional person's name.
- At least one calendar-date pair that has been independently validated.
- One partial or missing date.
- A family relationship supported by some records and absent or conflicting in another.
- One plausible lookalike identity that must not be merged.
- At least one genuinely unresolved discrepancy.

All names, document numbers, addresses, and other personal details must be fictional and clearly labelled as synthetic.

### Provenance requirement

Each displayed fact must identify its source document and page or text excerpt. If an exact page or quote cannot be reliably identified, the fact must be labelled as source-locator unavailable and should not be used as strong evidence.

## 9. Non-functional requirements

| Area | MVP requirement |
|---|---|
| Reliability | A single document failure must not abort the complete case run |
| Validation | Validate model JSON against schemas and validate all referenced IDs |
| Security | Keep Fireworks API key server-side; never bundle it in browser code |
| Privacy | Synthetic data only; disclose that inference is sent to a hosted provider |
| Performance | Use bounded concurrent document processing and measure actual latency |
| Reproducibility | Persist model ID, prompt version, schema version, and scoring version |
| Observability | Capture per-document status, request duration, error category, and run ID |
| Safety | No automatic identity merge, no legal conclusions, no identity verification claims |
| Portability | Keep model provider calls behind an inference adapter |

## 10. Analytics and evaluation metrics

Do not optimize only for speed. Track:

### Extraction quality
- Attribute-level precision and recall against the synthetic answer key.
- Correct source-document/page attribution rate.
- Percentage of facts with a valid quoted excerpt.

### Reconciliation quality
- Precision of accepted candidate suggestions against the answer key.
- Recall of true candidate relationships surfaced for review.
- False-positive candidate links, especially the lookalike record.
- Conflict detection accuracy.
- Correctly unresolved cases (the system should not force a match).

### Operational performance
- Sequential end-to-end processing time.
- Concurrent end-to-end processing time.
- Per-document latency distribution.
- Retry rate and schema-validation failure rate.

### UX demonstration
- Time from upload to first reviewable graph.
- Number of clicks to inspect a conflict and record a review decision.
- Whether a new viewer can explain why a candidate was or was not linked after a short demo.

## 11. Acceptance test scenarios

| ID | Scenario | Expected result |
|---|---|---|
| AT-01 | Two mentions have the same normalized name and supported equivalent DOB | Candidate link ranked; agreement evidence shown |
| AT-02 | Two names differ only by a known transliteration variant | Possible-equivalent status; original forms retained |
| AT-03 | Dates use the supported Gregorian and alternate calendar pair | Deterministic converter identifies equivalence; conversion method shown |
| AT-04 | One record has only a year of birth | Missing precision shown; no invented month/day |
| AT-05 | A lookalike record has a similar name but conflicting DOB and identifiers | Conflicts visible; it must not be silently merged |
| AT-06 | One document fails extraction | Other documents complete; failed document is retryable |
| AT-07 | Model cites a fact ID that does not exist | Explanation rejected or regenerated; invalid citation is not displayed |
| AT-08 | User defers a candidate match | Status and audit event saved; no merge occurs |
| AT-09 | User changes a prior decision | New audit event appended; previous decision remains in history |
| AT-10 | Same fixture is processed sequentially and concurrently | Both runs are measurable and produce comparable structured results |

## 12. MVP release checklist

- [ ] Eight-document synthetic fixture and human-authored answer key completed.
- [ ] Supported file types and limits documented in UI.
- [ ] Pinned open-weight model selected and verified for event eligibility.
- [ ] No closed-model fallback or hidden non-open AI provider.
- [ ] Extraction JSON schema validated.
- [ ] Raw values and source references preserved.
- [ ] Calendar conversion test cases independently validated.
- [ ] Candidate ranking is deterministic and labelled as a prioritization score.
- [ ] Lookalike identity is not automatically merged.
- [ ] Graph and evidence detail panel work end to end.
- [ ] Accept / reject / defer actions create audit events.
- [ ] Latency and reconciliation evaluation results recorded.
- [ ] Synthetic-data disclaimer and product limitations visible.
- [ ] Demo video and submission documentation completed.

## 13. Dependencies and assumptions

- Fireworks Nexus access and sufficient inference quota are available.
- The selected model is available to the hackathon account and supports the required text and (if used) image inputs.
- The event permits the selected model and hosted inference route under its open-weight-only rules.
- The developer can prepare or generate a synthetic document packet.
- The MVP can prioritize text-based PDFs and supported images; handwriting and complex scans are not required.

## 14. Deferred roadmap

### Post-hackathon validation
- Interview immigration caseworkers and legal-service organizations.
- Test workflow fit with a small set of redacted or consented sample packets under an approved data-handling arrangement.
- Identify the most common languages, scripts, transliteration conventions, and calendars.
- Validate whether source references meet reviewer expectations.

### Potential product extensions
- Configurable country/document profiles.
- Additional transliteration and calendar libraries with tested coverage.
- Human-confirmed entity clusters across multiple records.
- Reviewer collaboration and supervisor sign-off.
- Secure organization-level deployment, access controls, and retention policies.
- Integrations with existing case-management systems, only after customer discovery.
