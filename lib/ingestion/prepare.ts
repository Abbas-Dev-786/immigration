/**
 * Document preparation dispatcher: detects the content type from magic bytes
 * and produces the page-labelled text/image representation used by extraction.
 */

import "server-only";

import { getServerEnv } from "@/lib/env/server";
import { AppError } from "@/lib/errors";
import type { DocumentRow } from "@/lib/supabase/database.types";
import { detectFileType } from "@/lib/validation/files";

import { prepareImageDocument } from "./image";
import { preparePdfDocument } from "./pdf";
import { prepareTextDocument } from "./text";
import type { PreparedDocumentInput } from "./types";

export async function prepareDocumentInput(
  document: Pick<DocumentRow, "id" | "filename">,
  buffer: Uint8Array,
): Promise<PreparedDocumentInput> {
  const env = getServerEnv();
  const detected = detectFileType(buffer);

  if (detected === null) {
    throw new AppError("UNSUPPORTED_FILE_TYPE", {
      message: `"${document.filename}" is not a supported PDF, TXT, PNG, or JPG file.`,
    });
  }

  switch (detected.type) {
    case "txt":
      return prepareTextDocument({
        documentId: document.id,
        filename: document.filename,
        buffer,
      });
    case "pdf":
      return preparePdfDocument({
        documentId: document.id,
        filename: document.filename,
        buffer,
        maxPages: env.MAX_PAGES_PER_DOCUMENT,
      });
    case "png":
    case "jpeg":
      return prepareImageDocument({
        documentId: document.id,
        filename: document.filename,
        buffer,
      });
  }
}
