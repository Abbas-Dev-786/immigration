#!/usr/bin/env node
// Generates the eight synthetic fixture files for the IdentityGraph demo case.
//
// Sources live in fixtures/synthetic-case/source/*.txt (human-editable).
// Outputs are written to fixtures/synthetic-case/files/ and are committed so
// the app never needs to generate fixtures at runtime.
//
// - TXT documents are copied verbatim.
// - Text-based PDFs are produced with a tiny dependency-free PDF 1.4 writer.
// - Image documents (scanned PDF + PNG) are rendered with CoreText via
//   scripts/render-doc.swift (macOS only). The scanned PDF embeds the rendered
//   JPEG as a full-page image XObject (DCTDecode).
//
// Usage: node scripts/generate-fixtures.mjs

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CASE_DIR = path.join(ROOT, "fixtures", "synthetic-case");
const SRC_DIR = path.join(CASE_DIR, "source");
const OUT_DIR = path.join(CASE_DIR, "files");
const RENDER_SCRIPT = path.join(ROOT, "scripts", "render-doc.swift");

const DOCS = [
  {
    id: "D1",
    filename: "D1-passport-extract.pdf",
    format: "text_pdf",
    source: "D1-passport-extract.txt",
  },
  {
    id: "D2",
    filename: "D2-birth-certificate.pdf",
    format: "scanned_pdf",
    source: "D2-birth-certificate.txt",
    render: { width: 900, height: 1200, fontSize: 34, font: "GeezaPro", rtl: true },
  },
  {
    id: "D3",
    filename: "D3-previous-application.pdf",
    format: "text_pdf",
    source: "D3-previous-application.txt",
  },
  {
    id: "D4",
    filename: "D4-travel-record.txt",
    format: "txt",
    source: "D4-travel-record.txt",
  },
  {
    id: "D5",
    filename: "D5-family-attestation.pdf",
    format: "text_pdf",
    source: "D5-family-attestation.txt",
  },
  {
    id: "D6",
    filename: "D6-government-record.pdf",
    format: "text_pdf",
    source: "D6-government-record.txt",
  },
  {
    id: "D7",
    filename: "D7-second-passport.png",
    format: "png",
    source: "D7-second-passport.txt",
    render: { width: 900, height: 1200, fontSize: 27, font: "Helvetica", rtl: false },
  },
  {
    id: "D8",
    filename: "D8-supporting-statement.txt",
    format: "txt",
    source: "D8-supporting-statement.txt",
  },
];

// ---------------------------------------------------------------------------
// Minimal PDF writer (text pages + single full-page JPEG image pages)
// ---------------------------------------------------------------------------

const PAGE_W = 595; // A4 points
const PAGE_H = 842;

function escapePdfText(s) {
  return s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** Assemble numbered PDF objects (1-based) into a complete PDF buffer. */
function assemblePdf(objects) {
  const chunks = [];
  let offset = 0;
  const push = (data) => {
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, "latin1");
    chunks.push(buf);
    offset += buf.length;
  };

  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(offset);
    push(`${index + 1} 0 obj\n`);
    push(body);
    push("\nendobj\n");
  });

  const xrefStart = offset;
  const count = objects.length + 1;
  let xref = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let i = 1; i < count; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  push(xref);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);
  return Buffer.concat(chunks);
}

function textPagePdf(lines) {
  const fontSize = 11;
  const leading = 16;
  const margin = 56;
  let content = `1 1 1 rg 0 0 ${PAGE_W} ${PAGE_H} re f\n0 g\nBT\n/F1 ${fontSize} Tf\n${leading} TL\n1 0 0 1 ${margin} ${PAGE_H - margin - fontSize} Tm\n`;
  for (const line of lines) {
    content += `(${escapePdfText(line)}) Tj\nT*\n`;
  }
  content += "ET\n";
  const contentBuf = Buffer.from(content, "latin1");

  const objects = [
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>", "latin1"),
    Buffer.from("<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "latin1"),
    Buffer.from(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
      "latin1"
    ),
    Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>", "latin1"),
    Buffer.concat([
      Buffer.from(`<< /Length ${contentBuf.length} >>\nstream\n`, "latin1"),
      contentBuf,
      Buffer.from("endstream", "latin1"),
    ]),
  ];
  return assemblePdf(objects);
}

function imagePagePdf(jpeg, width, height) {
  const hPt = (PAGE_W * height) / width;
  const y = (PAGE_H - hPt) / 2;
  const content = `q ${PAGE_W} 0 0 ${hPt.toFixed(2)} 0 ${y.toFixed(2)} cm /Im1 Do Q\n`;
  const contentBuf = Buffer.from(content, "latin1");

  const objects = [
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>", "latin1"),
    Buffer.from("<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "latin1"),
    Buffer.from(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>`,
      "latin1"
    ),
    Buffer.concat([
      Buffer.from(
        `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
        "latin1"
      ),
      jpeg,
      Buffer.from("\nendstream", "latin1"),
    ]),
    Buffer.concat([
      Buffer.from(`<< /Length ${contentBuf.length} >>\nstream\n`, "latin1"),
      contentBuf,
      Buffer.from("endstream", "latin1"),
    ]),
  ];
  return assemblePdf(objects);
}

// ---------------------------------------------------------------------------
// Image rendering via CoreText (macOS)
// ---------------------------------------------------------------------------

function renderImage(outPath, sourcePath, render) {
  const moduleCache = fs.mkdtempSync(path.join(os.tmpdir(), "ig-swift-modcache-"));
  try {
    execFileSync(
      "swift",
      [
        "-module-cache-path",
        moduleCache,
        RENDER_SCRIPT,
        outPath,
        String(render.width),
        String(render.height),
        String(render.fontSize),
        render.font,
        render.rtl ? "1" : "0",
        sourcePath,
      ],
      { stdio: ["ignore", "ignore", "inherit"] }
    );
  } finally {
    fs.rmSync(moduleCache, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

fs.mkdirSync(OUT_DIR, { recursive: true });

for (const doc of DOCS) {
  const sourcePath = path.join(SRC_DIR, doc.source);
  const outPath = path.join(OUT_DIR, doc.filename);
  const text = fs.readFileSync(sourcePath, "utf8");
  const lines = text.replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n");

  if (doc.format === "txt") {
    fs.writeFileSync(outPath, text, "utf8");
  } else if (doc.format === "text_pdf") {
    const nonAscii = lines.filter((line) => /[^\x20-\x7E]/.test(line));
    if (nonAscii.length > 0) {
      throw new Error(`${doc.id}: text PDF writer supports ASCII only; found non-ASCII lines`);
    }
    fs.writeFileSync(outPath, textPagePdf(lines));
  } else if (doc.format === "png") {
    renderImage(outPath, sourcePath, doc.render);
  } else if (doc.format === "scanned_pdf") {
    const tmpJpeg = path.join(os.tmpdir(), `ig-${doc.id}-${process.pid}.jpg`);
    try {
      renderImage(tmpJpeg, sourcePath, doc.render);
      const jpeg = fs.readFileSync(tmpJpeg);
      fs.writeFileSync(outPath, imagePagePdf(jpeg, doc.render.width, doc.render.height));
    } finally {
      fs.rmSync(tmpJpeg, { force: true });
    }
  } else {
    throw new Error(`Unknown format: ${doc.format}`);
  }
  const size = fs.statSync(outPath).size;
  console.log(`${doc.id} -> ${doc.filename} (${doc.format}, ${size} bytes)`);
}

console.log(`\nFixtures written to ${path.relative(ROOT, OUT_DIR)}`);
