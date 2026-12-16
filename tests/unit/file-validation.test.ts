import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  detectFileType,
  sanitizeFilename,
  sha256Hex,
  validateUploadBatch,
} from "@/lib/validation/files";

const FIXTURE_DIR = path.join(process.cwd(), "fixtures", "synthetic-case", "files");

function readFixture(filename: string): Uint8Array {
  return new Uint8Array(readFileSync(path.join(FIXTURE_DIR, filename)));
}

describe("detectFileType", () => {
  it("detects the synthetic PDF fixtures by magic bytes", () => {
    expect(detectFileType(readFixture("D1-passport-extract.pdf"))?.type).toBe("pdf");
    expect(detectFileType(readFixture("D2-birth-certificate.pdf"))?.type).toBe("pdf");
  });

  it("detects the PNG fixture", () => {
    expect(detectFileType(readFixture("D7-second-passport.png"))?.type).toBe("png");
  });

  it("detects UTF-8 text fixtures including Persian script", () => {
    expect(detectFileType(readFixture("D4-travel-record.txt"))?.type).toBe("txt");
    expect(detectFileType(readFixture("D8-supporting-statement.txt"))?.type).toBe("txt");
  });

  it("detects a JPEG by its signature", () => {
    const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    expect(detectFileType(jpegHeader)?.type).toBe("jpeg");
  });

  it("rejects binary content, empty input and whitespace-only text", () => {
    expect(detectFileType(new Uint8Array([0x00, 0x01, 0x02, 0x03, 0xff, 0xfe]))).toBeNull();
    expect(detectFileType(new Uint8Array())).toBeNull();
    expect(detectFileType(new TextEncoder().encode("   \n\t "))).toBeNull();
  });
});

describe("sha256Hex", () => {
  it("matches the known SHA-256 of 'abc'", () => {
    expect(sha256Hex(new TextEncoder().encode("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("sanitizeFilename", () => {
  it("strips path components and control characters", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename("C:\\temp\\report.pdf")).toBe("report.pdf");
    expect(sanitizeFilename("bad\u0000name\u001f.txt")).toBe("badname.txt");
    expect(sanitizeFilename("   ")).toBe("document");
  });
});

describe("validateUploadBatch", () => {
  const limits = { maxDocuments: 2, maxFileSizeBytes: 1024 * 1024 };
  const textBuffer = new TextEncoder().encode("Synthetic record");
  const binaryBuffer = new Uint8Array([0x00, 0x01, 0x02, 0x03]);

  it("accepts supported files and rejects unsupported ones per file", () => {
    const result = validateUploadBatch({
      existingDocumentCount: 0,
      limits,
      files: [
        { filename: "note.txt", size: textBuffer.byteLength, buffer: textBuffer },
        { filename: "blob.bin", size: binaryBuffer.byteLength, buffer: binaryBuffer },
      ],
    });

    expect(result.accepted.map((file) => file.filename)).toEqual(["note.txt"]);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]?.code).toBe("UNSUPPORTED_FILE_TYPE");
  });

  it("rejects oversized files with FILE_TOO_LARGE", () => {
    const result = validateUploadBatch({
      existingDocumentCount: 0,
      limits,
      files: [{ filename: "big.txt", size: 2 * 1024 * 1024, buffer: textBuffer }],
    });

    expect(result.accepted).toHaveLength(0);
    expect(result.rejected[0]?.code).toBe("FILE_TOO_LARGE");
  });

  it("rejects files beyond the remaining document slots", () => {
    const result = validateUploadBatch({
      existingDocumentCount: 1,
      limits,
      files: [
        { filename: "a.txt", size: textBuffer.byteLength, buffer: textBuffer },
        { filename: "b.txt", size: textBuffer.byteLength, buffer: textBuffer },
      ],
    });

    expect(result.accepted.map((file) => file.filename)).toEqual(["a.txt"]);
    expect(result.rejected[0]?.code).toBe("TOO_MANY_DOCUMENTS");
  });

  it("rejects everything when the case is already full", () => {
    const result = validateUploadBatch({
      existingDocumentCount: 2,
      limits,
      files: [{ filename: "a.txt", size: textBuffer.byteLength, buffer: textBuffer }],
    });

    expect(result.accepted).toHaveLength(0);
    expect(result.rejected[0]?.code).toBe("TOO_MANY_DOCUMENTS");
  });
});
