/**
 * POST /api/cases/[caseId]/process — start an analysis run.
 *
 * Returns a Server-Sent Events stream with live progress (`run_started`,
 * `document_started|completed|failed`, `stage`, `run_completed`, `run_error`).
 * If the client does not accept `text/event-stream`, the run executes to
 * completion and the outcome is returned as JSON instead.
 */

import type { NextRequest } from "next/server";
import { z } from "zod";

import type { RouteParams } from "@/lib/api/route-params";
import { errorResponse, jsonResponse } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/validation";
import { requireCaseOwner } from "@/lib/auth";
import { AppError, toAppError } from "@/lib/errors";
import { formatSseEvent, type RunStreamEvent } from "@/lib/pipeline/events";
import { createDefaultPipelineDeps, runProcessing } from "@/lib/pipeline/run";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const HEARTBEAT_INTERVAL_MS = 15_000;
/** Runs older than this are considered abandoned (route maxDuration is 300 s). */
const STALE_RUN_AFTER_MS = 10 * 60 * 1000;

const processRequestSchema = z.strictObject({
  mode: z.enum(["concurrent", "sequential"]).default("concurrent"),
  force_reprocess: z.boolean().default(false),
});

export async function POST(
  request: NextRequest,
  context: RouteParams<{ caseId: string }>,
): Promise<Response> {
  try {
    const { caseId } = await context.params;
    const { user, supabase } = await requireCaseOwner(caseId);
    const body = await parseJsonBody(request, processRequestSchema);

    const { count, error: countError } = await supabase
      .from("documents")
      .select("id", { count: "exact", head: true })
      .eq("case_id", caseId);

    if (countError) {
      throw new AppError("DB_ERROR", {
        message: "Could not check the case documents.",
        cause: countError,
      });
    }
    if ((count ?? 0) === 0) {
      throw new AppError("NO_DOCUMENTS");
    }

    const admin = createAdminClient();

    // A run left `running` by a crashed/timed-out invocation must not lock the
    // case forever: expire anything older than the maximum run duration.
    const staleCutoff = new Date(Date.now() - STALE_RUN_AFTER_MS).toISOString();
    const { error: expireError } = await admin
      .from("processing_runs")
      .update({ status: "failed", completed_at: new Date().toISOString() })
      .eq("case_id", caseId)
      .eq("status", "running")
      .lt("started_at", staleCutoff);

    if (expireError) {
      throw new AppError("DB_ERROR", {
        message: "Could not check for running analyses.",
        cause: expireError,
      });
    }

    const { data: runningRun, error: runningError } = await admin
      .from("processing_runs")
      .select("id")
      .eq("case_id", caseId)
      .eq("status", "running")
      .limit(1)
      .maybeSingle();

    if (runningError) {
      throw new AppError("DB_ERROR", {
        message: "Could not check for running analyses.",
        cause: runningError,
      });
    }
    if (runningRun !== null) {
      throw new AppError("RUN_IN_PROGRESS");
    }
    const deps = createDefaultPipelineDeps(admin);
    const acceptHeader = request.headers.get("accept") ?? "";

    if (!acceptHeader.includes("text/event-stream")) {
      const outcome = await runProcessing({
        caseId,
        userId: user.id,
        mode: body.mode,
        forceReprocess: body.force_reprocess,
        deps,
      });
      return jsonResponse(outcome);
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;

        const safeEnqueue = (chunk: string): void => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            closed = true;
          }
        };

        const emit = (event: RunStreamEvent): void => {
          safeEnqueue(formatSseEvent(event));
        };

        const heartbeat = setInterval(() => {
          safeEnqueue(": ping\n\n");
        }, HEARTBEAT_INTERVAL_MS);

        runProcessing({
          caseId,
          userId: user.id,
          mode: body.mode,
          forceReprocess: body.force_reprocess,
          emit,
          deps,
        })
          .catch((error: unknown) => {
            const appError = toAppError(error);
            emit({ type: "run_error", code: appError.code, message: appError.message });
          })
          .finally(() => {
            clearInterval(heartbeat);
            if (!closed) {
              closed = true;
              try {
                controller.close();
              } catch {
                // Stream already closed by the client.
              }
            }
          });
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
