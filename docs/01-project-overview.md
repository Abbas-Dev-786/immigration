# IdentityGraph — Project Overview

**Document status:** Hackathon project brief  
**Version:** 1.0  
**Prepared:** 16 December 2026  
**Project:** IdentityGraph  
**Category:** Immigration operations / identity evidence reconciliation  
**Hackathon context:** Fireworks Ultra Fast Buildathon — Indie × Open-weight-only (confirm the current official rules before submission)

> **One-line description:** IdentityGraph helps immigration caseworkers reconcile inconsistent identity information across a document packet by producing ranked, evidence-linked match hypotheses and a human-reviewable identity evidence graph.

## 1. Executive summary

Immigration case files may contain multiple records for the same person, but identity details can vary across documents. Names may be transliterated differently or written in a different order; dates may use different calendar systems or formats; records may be incomplete; and family relationships may be described inconsistently.

IdentityGraph is an **identity evidence reconciliation engine**, not an immigration chatbot, document-management system, identity-verification service, or legal decision-maker. It processes a small packet of documents, extracts identity mentions and their source evidence, normalizes supported values, compares candidate records, highlights agreements and conflicts, and presents ranked hypotheses for a human reviewer.

The system never silently merges people or declares that a person's identity has been verified. A caseworker remains responsible for accepting, rejecting, or leaving a proposed relationship unresolved.

## 2. The problem

A caseworker reviewing a complex file may need to answer:

- Do these differently written names potentially refer to the same person?
- Are two dates genuinely inconsistent, or could they represent the same date in different calendars or formats?
- Which document supports each name, date, identifier, or relationship?
- Is a conflicting record evidence of a different person, a transcription error, or an unresolved ambiguity?
- Which discrepancies should be reviewed first?

Manual reconciliation is cognitively demanding because evidence is distributed across documents and often has to be compared repeatedly. Basic extraction or form filling does not fully solve the problem: a reviewer still needs to reason across records, understand conflicts, and trace each claim to its source.

### Research basis and market context

Urban Institute research on legal service providers assisting Afghan evacuees reports challenges involving missing identity records, inconsistent names and dates in documents, calendar differences, interpretation issues, and substantial administrative work:

- [Urban Institute — Navigating the Immigration System: Legal Service Providers Share Their Experience Assisting Afghan Evacuees (March 2024)](https://www.urban.org/sites/default/files/2024-03/Navigating%20the%20Immigration%20System.pdf)

The space is not empty. Products such as [DocketWise](https://www.g2.com/products/8am-docketwise/reviews), [LollyLaw](https://www.g2.com/products/lollylaw/reviews), [ParaLeagle](https://paraleagle.ai/how-it-works), and [InceptionAI](https://inceptionai.co/ai-immigration-case-prep-automation/) address parts of immigration case management, document extraction, consistency checking, or packet preparation. IdentityGraph must therefore differentiate on **reconciliation under inconsistency**, not generic document extraction or case management.

These sources establish a credible problem area, not proof of demand for IdentityGraph. Customer discovery with caseworkers and legal-service providers remains necessary.

## 3. Product vision and positioning

### Positioning

**An evidence-first identity reconciliation workspace for immigration caseworkers.**

IdentityGraph helps a reviewer inspect possible links between identity mentions across records, understand why records may or may not match, and resolve discrepancies with source evidence in view.

### Product promise

Turn a messy packet of identity records into a reviewable map of:

1. Identity mentions found in each document.
2. Candidate relationships between those mentions.
3. Attributes that agree, may be equivalent after normalization, conflict, or are missing.
4. The original source for every extracted fact.
5. Human decisions and the reasons for those decisions.

### What IdentityGraph is not

- It does not verify a person's real-world identity.
- It does not determine immigration eligibility or provide legal advice.
- It does not make or recommend a legal outcome.
- It does not automatically merge records into a verified person profile.
- It is not a case-management platform, document repository, or form-filling product.
- It does not claim that a model-generated explanation is proof.

## 4. Target user and use case

### Primary persona: immigration caseworker / legal-service case assistant

A practitioner reviewing a complex case packet who needs to understand identity inconsistencies across multiple documents before escalating or resolving them with an attorney or authorized reviewer.

**Job to be done:** “Help me see which records may refer to the same person, what supports that possibility, what contradicts it, and exactly where each fact came from.”

### Secondary stakeholders

- Supervising attorney or accredited representative reviewing unresolved conflicts.
- Legal-aid or humanitarian organization evaluating document-review workflows.
- Research and product teams exploring safe, auditable AI-assisted evidence review.

## 5. MVP concept

### Input

A reviewer creates a demo case and uploads a small packet of approximately 6–12 synthetic records. The initial demo may use text-based PDF files, image files, or structured text extracts. No real client documents or personal data should be used in the hackathon demo.

### Core workflow

1. **Ingest:** Create a case and upload documents.
2. **Extract:** Process documents concurrently with an explicitly selected open-weight model through Fireworks Nexus. Extract person mentions, names, dates, identifiers, locations, and basic relationships with source references.
3. **Normalize:** Apply deterministic normalization for supported formats, including safe name normalization and explicitly supported calendar conversions. Preserve every original value.
4. **Reconcile:** Compare person mentions and rank candidate links using deterministic signals. Record agreement, possible equivalence, conflict, missing, or not-comparable states for each attribute.
5. **Explain:** Use the model to produce concise explanations grounded only in extracted evidence and deterministic comparison results.
6. **Review:** Display candidate links and conflicts in an evidence graph and review panel. A human can accept, reject, or leave each link unresolved.
7. **Audit:** Store the evidence references and every review decision.

## 6. What makes the project meaningfully AI-native

IdentityGraph uses open-weight models for tasks where language understanding is genuinely useful:

- Extracting identity mentions from varied document layouts and wording.
- Interpreting name order, transliteration variants, aliases, and ambiguous field labels.
- Identifying candidate interpretations when evidence is incomplete or inconsistent.
- Generating explanations that connect specific claims to source evidence.
- Processing multiple documents concurrently to make an interactive review workflow possible.

Deterministic code remains responsible for normalization, date conversion, comparison arithmetic, source tracking, and review-state management. The model does not decide identity or perform silent merges.

For the hackathon, use a pinned open-weight model ID via Nexus rather than an automatic model router. This makes the model choice auditable and avoids accidentally routing the task to a closed model. Confirm the model's current availability, license, vision support, and the event's definition of “open-weight-only” before final submission.

## 7. Demo scenario

Use a fictional case with eight synthetic records:

| Record | Type | Deliberate complication |
|---|---|---|
| D1 | Passport extract | Primary Latin-script name and date |
| D2 | Birth certificate | Name in another script and a supported non-Gregorian date |
| D3 | Previous application | Reordered name and an older transliteration |
| D4 | Travel record | Abbreviated name and partial date |
| D5 | Family attestation | Relationship evidence and a variant spelling |
| D6 | Government record | Partial or missing identity field |
| D7 | Second passport extract | Plausible lookalike name belonging to a different fictional person |
| D8 | Supporting statement | One contradictory or ambiguous relationship claim |

The dataset must include a human-authored answer key identifying true same-person links, definite non-matches, and deliberately unresolved cases. The answer key is for testing and demo narration; it must not be given to the model as input.

The demonstration should show that IdentityGraph can:

- Process the packet concurrently.
- Find plausible links despite name-order and transliteration differences.
- Recognize a valid calendar conversion using a deterministic library.
- Keep an apparently similar but different person separate.
- Highlight a genuine conflict and request human review.
- Show the source for each fact and the evidence behind each proposed link.

## 8. Hackathon MVP scope

### In scope

- One synthetic case workspace.
- Upload of supported PDF, PNG/JPG, and/or text documents, with explicit limits.
- Person-mention extraction for names, aliases, dates of birth, document identifiers, locations, and basic family relationships.
- Source provenance at document and page level, plus a short quoted excerpt where available.
- Deterministic normalization for a deliberately narrow set of name and date cases.
- Candidate pair generation and ranked match hypotheses.
- Evidence graph and a detailed comparison panel.
- Accept / reject / unresolved human review actions.
- Audit log of decisions.
- Measured sequential-versus-parallel processing latency.
- Synthetic fixtures and repeatable tests.

### Out of scope

- Real client data, production legal workflows, or production deployment.
- Identity verification, biometric matching, fraud detection, or immigration eligibility determinations.
- Legal advice, application recommendations, or automated filing.
- Automatic merging or deletion of person records.
- Broad support for every language, transliteration standard, calendar, or document type.
- Full case-management features, messaging, billing, CRM, or form filling.
- Unbounded OCR, handwriting recognition, or exhaustive scanned-document support.
- Production-grade data retention, compliance, and enterprise access controls.

## 9. Success criteria

The project is successful for the hackathon if it demonstrates all of the following:

### Product success

- A reviewer can upload and process the synthetic packet without developer intervention.
- The result makes the candidate relationships and conflicts easier to inspect than a raw document list.
- Every displayed fact can be traced to a source document and page or source excerpt.
- A reviewer can accept, reject, or defer a candidate link.
- No link is treated as a verified identity or merged without explicit human action.

### Technical success

- The pipeline uses a pinned open-weight model through Nexus, with no closed-model fallback.
- Multiple document jobs are processed concurrently with bounded concurrency and error handling.
- Model outputs are schema-validated before use.
- Normalization and scoring are reproducible and deterministic for the same inputs.
- Parallel and sequential latency are measured on the same fixture set.
- Extraction errors, unresolved conflicts, and false candidate links are reported honestly.

### Demo success

- A two-minute demo can explain the problem, upload the packet, show concurrent processing, inspect a correct candidate link, reject the lookalike record, and resolve or defer a conflict.
- The judge can understand the difference between model interpretation and deterministic evidence checks.

## 10. Main risks and mitigations

| Risk | Why it matters | MVP mitigation |
|---|---|---|
| False identity match | Could cause serious harm in a real case | Candidate hypotheses only; no automatic merge; always show conflicting evidence |
| Hallucinated facts or citations | Undermines trust | Require source excerpts; reject unsupported claims; explanations may only reference existing fact IDs |
| Model variability | Makes demo unreliable | Fixed synthetic fixtures, pinned model ID, schema validation, retries, and saved expected outputs for tests |
| Calendar conversion error | Could create false agreement | Support only selected calendars with a tested deterministic library; otherwise mark unknown |
| Transliteration ambiguity | Similar spellings do not prove identity | Use multiple signals and show alternatives; never treat name similarity as sufficient |
| Privacy exposure | Immigration records are sensitive | Synthetic data only; no real PII; server-side API key; disclose hosted inference in demo |
| Scope creep | Reduces reliability and polish | Limit attributes, formats, languages, and case size |
| Weak differentiation | Existing tools already extract and review documents | Center the product on ranked cross-record hypotheses, explicit conflict states, and source-linked human review |

## 11. Product principles

1. **Evidence before inference.** Show the source before the explanation.
2. **Uncertainty is a feature.** A clear “unresolved” result is better than a confident wrong match.
3. **No silent merges.** Only an authorized human reviewer can record a relationship decision.
4. **Preserve originals.** Normalized values never replace source values.
5. **Separate model output from deterministic facts.** Label each appropriately.
6. **Narrow before broad.** Support a few cases correctly rather than claiming universal coverage.

## 12. Suggested project pitch

> Immigration case files often contain conflicting names, dates, and identity details across different documents. Existing extraction tools can collect those facts, but caseworkers still have to reconcile them. IdentityGraph uses open-weight AI to identify candidate relationships and explain inconsistencies, while deterministic checks preserve source evidence and a human reviewer remains in control. It turns a messy packet into an auditable identity evidence graph—without pretending to verify identity or make legal decisions.

## 13. Open questions before production

- Which immigration workflow and document types should be supported first?
- Which languages, scripts, transliteration standards, and calendars are genuinely required by target users?
- What evidence would caseworkers consider sufficient to review a candidate match?
- Which existing tools do target organizations already use, and where does their workflow break down?
- What hosting, privacy, consent, retention, and jurisdictional requirements apply to real client data?
- Will target organizations pay for this capability, and who controls the budget?

## 14. Related documents

- [Product Requirements Document](./02-product-requirements.md)
- [Technical Design Document](./03-technical-design.md)
