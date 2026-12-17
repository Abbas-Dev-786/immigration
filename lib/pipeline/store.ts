/**
 * Persistence boundary for the processing pipeline.
 *
 * The production implementation wraps the Supabase admin client; tests provide
 * an in-memory implementation so the run lifecycle, concurrency and failure
 * isolation can be verified without a database.
 */

import "server-only";

import { appendCaseEvent, type AppendCaseEventInput } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";
import type {
  CaseStatus,
  DocumentRow,
  DocumentUpdate,
  ProcessingRunInsert,
  ProcessingRunRow,
  ProcessingRunUpdate,
} from "@/lib/supabase/database.types";

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  return (error as { code?: unknown }).code === "23505";
}

export interface PipelineStore {
  listDocuments(caseId: string): Promise<DocumentRow[]>;
  createRun(input: ProcessingRunInsert): Promise<ProcessingRunRow>;
  updateRun(runId: string, patch: ProcessingRunUpdate): Promise<void>;
  updateDocument(documentId: string, patch: DocumentUpdate): Promise<void>;
  updateCaseStatus(caseId: string, status: CaseStatus): Promise<void>;
  appendEvent(input: AppendCaseEventInput): Promise<void>;
}

export function createSupabasePipelineStore(admin: AdminSupabaseClient): PipelineStore {
  return {
    async listDocuments(caseId: string): Promise<DocumentRow[]> {
      const { data, error } = await admin
        .from("documents")
        .select("*")
        .eq("case_id", caseId)
        .order("created_at", { ascending: true });

      if (error) {
        throw new AppError("DB_ERROR", {
          message: "Could not load documents for processing.",
          cause: error,
        });
      }
      return data ?? [];
    },

    async createRun(input: ProcessingRunInsert): Promise<ProcessingRunRow> {
      const { data, error } = await admin
        .from("processing_runs")
        .insert(input)
        .select("*")
        .single();

      if (error !== null && isUniqueViolation(error)) {
        // Partial unique index `processing_runs_one_running_per_case` (migration 0002).
        throw new AppError("RUN_IN_PROGRESS");
      }
      if (error || data === null) {
        throw new AppError("DB_ERROR", {
          message: "Could not create a processing run.",
          cause: error ?? undefined,
        });
      }
      return data;
    },

    async updateRun(runId: string, patch: ProcessingRunUpdate): Promise<void> {
      const { error } = await admin.from("processing_runs").update(patch).eq("id", runId);
      if (error) {
        throw new AppError("DB_ERROR", {
          message: "Could not update the processing run.",
          cause: error,
        });
      }
    },

    async updateDocument(documentId: string, patch: DocumentUpdate): Promise<void> {
      const { error } = await admin.from("documents").update(patch).eq("id", documentId);
      if (error) {
        throw new AppError("DB_ERROR", {
          message: "Could not update the document.",
          cause: error,
        });
      }
    },

    async updateCaseStatus(caseId: string, status: CaseStatus): Promise<void> {
      const { error } = await admin.from("cases").update({ status }).eq("id", caseId);
      if (error) {
        throw new AppError("DB_ERROR", {
          message: "Could not update the case status.",
          cause: error,
        });
      }
    },

    async appendEvent(input: AppendCaseEventInput): Promise<void> {
      await appendCaseEvent(admin, input);
    },
  };
}
