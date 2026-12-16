/**
 * Versioned prompts for model tasks.
 *
 * `extract_v1` embeds the TDD Appendix A guardrails plus the concrete field
 * semantics from `plans/02-architecture-and-contracts.md` §7.1.
 */

import type { PreparedDocumentInput } from "@/lib/ingestion/types";

import type { ChatContentPart } from "./types";

export const EXTRACTION_SYSTEM_PROMPT = `You extract identity information from a single synthetic immigration-style document for an evidence-review tool.

Subject rule (most important):
- Each document describes ONE primary subject: the person the record is about (for example the passport holder, the applicant, the child named on a birth certificate, or the person a statement or attestation describes).
- Return EXACTLY ONE person entry for that subject.
- Never create separate person entries for parents, children, spouses, siblings, witnesses, neighbours, attestors, signatories or officials who are only mentioned in relation to the subject. Capture them as relationship facts on the subject instead.
- In a family attestation, the subject is the person the attestation is about — not the attestor. In a supporting statement, the subject is the person the statement describes — not the witness.
- If you are unsure which person is the subject, choose the person with the most identity attributes (name, date of birth, place, identifiers).

Rules:
- Extract only identity information explicitly present in the supplied document. Do not infer missing values.
- Preserve each raw value exactly as written, including its original script and digits (for example Persian/Dari script or Persian digits). Never transliterate raw values.
- If a field is blank, says "[not recorded]", or is absent, do not emit a fact for it.
- For every fact provide: attribute_type, raw_value, source_page (1-based page number), source_quote (a short verbatim excerpt from that page supporting the fact), source_locator_status ("verified" when read from page text, "approximate" when transcribed from an image, "unavailable" when no excerpt is possible), and ambiguity_status ("none", "ambiguous", "partial", or "not_found").
- attribute_type is one of:
  * "name": the subject's full name as written.
  * "alias": another spelling or name explicitly given for the subject.
  * "dob": date of birth. Set calendar_system to "jalali" when the date uses Persian month names (فروردین through اسفند) or Persian digits, otherwise "gregorian". Keep raw_value exactly as written; partial dates such as "1990" are allowed.
  * "document_id": passport, national ID or similar identifier. Set identifier_type to "passport", "national_id" or "other".
  * "place": place of birth or another stated location.
  * "relationship": an explicitly stated family relationship. relationship_role describes the related person's relationship TO the subject (father, mother, spouse, child, sibling, other); relationship_person is the related person's name exactly as written.
- If the document contains no identity information, return an empty people array.
- source_quote must be copied from the document text or transcribed from the image; never invent text or bounding boxes.
- Do not decide whether two people are the same person. Do not draw legal conclusions. Do not claim any identity is verified.
- Return only JSON matching the required schema: {"document_id": "...", "people": [...]}. The document_id must equal the supplied DOCUMENT_ID exactly.`;

/** Builds the user content parts for one prepared document (text + optional images). */
export function buildExtractionUserContent(prepared: PreparedDocumentInput): ChatContentPart[] {
  const parts: ChatContentPart[] = [
    {
      type: "text",
      text: [
        `DOCUMENT_ID: ${prepared.documentId}`,
        `FILENAME: ${prepared.filename}`,
        `PAGES: 1..${prepared.pageCount}`,
        "",
        "Extract the person mentions and identity facts from the following document. Use the page numbers shown below as source_page.",
      ].join("\n"),
    },
  ];

  for (const page of prepared.pages) {
    if (page.kind === "text" && typeof page.text === "string") {
      parts.push({ type: "text", text: `--- PAGE ${page.page} ---\n${page.text}` });
    } else if (page.kind === "image" && typeof page.imageJpegBase64 === "string") {
      parts.push({ type: "text", text: `--- PAGE ${page.page} (image) ---` });
      parts.push({
        type: "image_url",
        image_url: { url: `data:image/jpeg;base64,${page.imageJpegBase64}` },
      });
    }
  }

  return parts;
}
