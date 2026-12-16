/**
 * Synthetic demo case loader.
 *
 * Creates a case owned by the signed-in user and uploads the eight committed
 * fixture documents (D1–D8) into private storage. The answer key is never read
 * here — it is evaluation-only and must not enter application runtime data.
 */

import "server-only";

import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { appendCaseEvent } from "@/lib/audit";
import {
  DEMO_CASE_DESCRIPTION,
  DEMO_CASE_TITLE,
  DEMO_FIXTURE_FILES,
} from "@/lib/constants";
import { createCase } from "@/lib/data/cases";
import { insertDocument } from "@/lib/data/documents";
import { documentStoragePath, removeCaseObjects, uploadDocumentObject } from "@/lib/data/storage";
import { AppError, isAppError } from "@/lib/errors";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";
import { detectFileType, estimateInitialPageCount, sha256Hex } from "@/lib/validation/files";

const FIXTURE_DIRECTORY = path.join(process.cwd(), "fixtures", "synthetic-case", "files");

export interface DemoCaseResult {
  readonly caseId: string;
}

export async function loadSyntheticDemoCase(
  admin: AdminSupabaseClient,
  ownerId: string,
): Promise<DemoCaseResult> {
  const caseRow = await createCase(admin, ownerId, {
    title: DEMO_CASE_TITLE,
    description: DEMO_CASE_DESCRIPTION,
  });

  try {
    for (const fixture of DEMO_FIXTURE_FILES) {
      const fixturePath = path.join(FIXTURE_DIRECTORY, fixture.filename);
      const buffer = new Uint8Array(await readFile(fixturePath));

      const detected = detectFileType(buffer);
      if (detected === null) {
        throw new AppError("UNSUPPORTED_FILE_TYPE", {
          message: `Fixture ${fixture.filename} could not be classified.`,
        });
      }

      const documentId = randomUUID();
      const storagePath = documentStoragePath(ownerId, caseRow.id, documentId, detected.extension);

      await uploadDocumentObject(admin, {
        path: storagePath,
        buffer,
        contentType: detected.mimeType,
      });

      await insertDocument(admin, {
        id: documentId,
        case_id: caseRow.id,
        filename: fixture.filename,
        mime_type: detected.mimeType,
        storage_path: storagePath,
        file_sha256: sha256Hex(buffer),
        page_count: estimateInitialPageCount(detected.type),
        status: "queued",
      });
    }

    await appendCaseEvent(admin, {
      caseId: caseRow.id,
      eventType: "demo_case_loaded",
      actorId: ownerId,
      payload: { documents: DEMO_FIXTURE_FILES.length },
    });

    return { caseId: caseRow.id };
  } catch (error) {
    // Roll back a partially loaded case so the user never sees half a packet.
    try {
      await removeCaseObjects(admin, ownerId, caseRow.id);
    } catch {
      // Best-effort cleanup; the database cascade below still removes the rows.
    }
    await admin.from("cases").delete().eq("id", caseRow.id);
    throw isAppError(error) ? error : new AppError("UNKNOWN", { cause: error });
  }
}
