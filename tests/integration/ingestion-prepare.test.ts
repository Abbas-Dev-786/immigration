import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { prepareDocumentInput } from "@/lib/ingestion/prepare";

const FIXTURE_DIR = path.join(process.cwd(), "fixtures", "synthetic-case", "files");

function readFixture(filename: string): Uint8Array {
  return new Uint8Array(readFileSync(path.join(FIXTURE_DIR, filename)));
}

describe("prepareDocumentInput (hybrid ingestion)", () => {
  it("extracts page text from a text-based PDF", async () => {
    const prepared = await prepareDocumentInput(
      { id: "doc-d1", filename: "D1-passport-extract.pdf" },
      readFixture("D1-passport-extract.pdf"),
    );

    expect(prepared.pageCount).toBe(1);
    expect(prepared.pages[0]?.kind).toBe("text");
    expect(prepared.pages[0]?.text).toContain("P1234567");
    expect(prepared.pages[0]?.text).toContain("21 MAR 1990");
  }, 30_000);

  it("renders a scanned PDF page (no text layer) as a JPEG image page", async () => {
    const prepared = await prepareDocumentInput(
      { id: "doc-d2", filename: "D2-birth-certificate.pdf" },
      readFixture("D2-birth-certificate.pdf"),
    );

    expect(prepared.pageCount).toBe(1);
    expect(prepared.pages[0]?.kind).toBe("image");
    expect(prepared.pages[0]?.imageJpegBase64?.length ?? 0).toBeGreaterThan(1000);
    expect(prepared.totalChars).toBe(0);
  }, 30_000);

  it("reads a UTF-8 TXT document as one text page", async () => {
    const prepared = await prepareDocumentInput(
      { id: "doc-d4", filename: "D4-travel-record.txt" },
      readFixture("D4-travel-record.txt"),
    );

    expect(prepared.pageCount).toBe(1);
    expect(prepared.pages[0]?.kind).toBe("text");
    expect(prepared.pages[0]?.text).toContain("M RAHIMI");
  });

  it("normalizes a PNG image to a bounded JPEG page", async () => {
    const prepared = await prepareDocumentInput(
      { id: "doc-d7", filename: "D7-second-passport.png" },
      readFixture("D7-second-passport.png"),
    );

    expect(prepared.pageCount).toBe(1);
    expect(prepared.pages[0]?.kind).toBe("image");
    expect(prepared.pages[0]?.imageJpegBase64?.length ?? 0).toBeGreaterThan(1000);
  }, 30_000);

  it("rejects unsupported bytes", async () => {
    await expect(
      prepareDocumentInput(
        { id: "doc-x", filename: "blob.bin" },
        new Uint8Array([0x00, 0x01, 0x02, 0x03, 0xff]),
      ),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_FILE_TYPE" });
  });
});
