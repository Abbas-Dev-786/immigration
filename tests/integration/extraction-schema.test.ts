import { describe, expect, it } from "vitest";

import { AppError, isAppError } from "@/lib/errors";
import { postValidateExtraction } from "@/lib/inference/schemas";

const DOCUMENT_ID = "11111111-1111-4111-8111-111111111111";
const CONTEXT = { documentId: DOCUMENT_ID, pageCount: 2, modelId: "test-model" } as const;

function makeRaw(overrides: { document_id?: string; people?: unknown[] } = {}): unknown {
  return {
    document_id: overrides.document_id ?? DOCUMENT_ID,
    people: overrides.people ?? [
      {
        mention_key: "p1",
        role_in_document: "passport holder",
        display_name: "MARYAM RAHIMI",
        extraction_status: "complete",
        facts: [
          {
            attribute_type: "name",
            raw_value: "MARYAM RAHIMI",
            source_page: 1,
            source_quote: "Given names: MARYAM",
            source_locator_status: "verified",
          },
          {
            attribute_type: "document_id",
            raw_value: "P1234567",
            source_page: 1,
            source_quote: "Passport number: P1234567",
            source_locator_status: "verified",
          },
        ],
      },
    ],
  };
}

function captureAppError(run: () => unknown): AppError {
  try {
    run();
  } catch (error) {
    if (isAppError(error)) return error;
    throw error;
  }
  throw new Error("Expected an AppError to be thrown");
}

describe("postValidateExtraction", () => {
  it("accepts a valid extraction and defaults identifier_type to 'other'", () => {
    const result = postValidateExtraction(makeRaw(), CONTEXT);

    expect(result.documentId).toBe(DOCUMENT_ID);
    expect(result.mentions).toHaveLength(1);
    expect(result.mentions[0]?.facts).toHaveLength(2);
    expect(result.mentions[0]?.facts[0]?.evidenceGrade).toBe(true);
    expect(result.mentions[0]?.facts[1]?.identifierType).toBe("other");
  });

  it("rejects a response for a different document", () => {
    const error = captureAppError(() =>
      postValidateExtraction(makeRaw({ document_id: "another-document" }), CONTEXT),
    );
    expect(error.code).toBe("MODEL_DOCUMENT_ID_MISMATCH");
  });

  it("rejects an unknown attribute_type as a schema failure", () => {
    const raw = makeRaw({
      people: [
        {
          mention_key: "p1",
          extraction_status: "complete",
          facts: [
            {
              attribute_type: "passport_photo",
              raw_value: "x",
              source_page: 1,
              source_quote: "x",
              source_locator_status: "verified",
            },
          ],
        },
      ],
    });

    const error = captureAppError(() => postValidateExtraction(raw, CONTEXT));
    expect(error.code).toBe("MODEL_SCHEMA_INVALID");
  });

  it("downgrades an out-of-range page to an unavailable, non-evidence-grade fact", () => {
    const raw = makeRaw({
      people: [
        {
          mention_key: "p1",
          extraction_status: "complete",
          facts: [
            {
              attribute_type: "dob",
              raw_value: "21 MAR 1990",
              source_page: 9,
              source_quote: "Date of birth: 21 MAR 1990",
              source_locator_status: "verified",
            },
          ],
        },
      ],
    });

    const fact = postValidateExtraction(raw, CONTEXT).mentions[0]?.facts[0];
    expect(fact?.sourcePage).toBeNull();
    expect(fact?.sourceLocatorStatus).toBe("unavailable");
    expect(fact?.evidenceGrade).toBe(false);
  });

  it("downgrades an empty quote to an unavailable, non-evidence-grade fact", () => {
    const raw = makeRaw({
      people: [
        {
          mention_key: "p1",
          extraction_status: "complete",
          facts: [
            {
              attribute_type: "place",
              raw_value: "KABUL",
              source_page: 1,
              source_quote: "   ",
              source_locator_status: "verified",
            },
          ],
        },
      ],
    });

    const fact = postValidateExtraction(raw, CONTEXT).mentions[0]?.facts[0];
    expect(fact?.sourceQuote).toBeNull();
    expect(fact?.sourceLocatorStatus).toBe("unavailable");
    expect(fact?.evidenceGrade).toBe(false);
  });

  it("drops blank raw values and de-duplicates mention keys", () => {
    const person = {
      mention_key: "p1",
      extraction_status: "complete",
      facts: [
        {
          attribute_type: "name",
          raw_value: "   ",
          source_page: 1,
          source_quote: "Name: x",
          source_locator_status: "verified",
        },
      ],
    };

    const result = postValidateExtraction(makeRaw({ people: [person, person] }), CONTEXT);

    expect(result.mentions.map((mention) => mention.mentionKey)).toEqual(["p1", "p1_2"]);
    expect(result.mentions[0]?.facts).toHaveLength(0);
  });

  it("rejects more than the maximum number of mentions", () => {
    const people = Array.from({ length: 9 }, (_, index) => ({
      mention_key: `p${String(index + 1)}`,
      extraction_status: "complete",
      facts: [],
    }));

    const error = captureAppError(() => postValidateExtraction(makeRaw({ people }), CONTEXT));
    expect(error.code).toBe("MODEL_SCHEMA_INVALID");
  });
});
