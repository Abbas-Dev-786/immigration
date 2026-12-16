/**
 * RLS isolation check (Phase 1 gate).
 *
 * Creates two throwaway Supabase Auth users with the publishable key and
 * verifies through the PostgREST Data API that:
 *   1. user A can insert a case owned by themselves (RLS insert policy),
 *   2. user B cannot read user A's case (RLS select policy hides the row),
 *   3. user B cannot create a case claiming user A as owner (WITH CHECK),
 *   4. user A can delete their own case (cleanup).
 *
 * Requires "Confirm email" to be OFF in Supabase Auth (sign-up returns a session).
 * Usage: pnpm tsx scripts/check-rls.ts
 */

import { randomUUID } from "node:crypto";

try {
  process.loadEnvFile();
} catch {
  // .env may be absent in CI; variables then come from the shell environment.
}

interface SupabaseConfig {
  readonly supabaseUrl: string;
  readonly publishableKey: string;
}

function requireSupabaseConfig(): SupabaseConfig {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in the environment.",
    );
    process.exit(1);
  }

  return { supabaseUrl, publishableKey };
}

const CONFIG = requireSupabaseConfig();

interface AuthSession {
  readonly accessToken: string;
  readonly userId: string;
}

interface RestOptions {
  readonly method: "GET" | "POST" | "DELETE";
  readonly token: string;
  readonly body?: string;
  readonly headers?: Record<string, string>;
}

interface RestResult {
  readonly status: number;
  readonly ok: boolean;
  readonly bodyText: string;
}

interface CheckResult {
  readonly check: string;
  readonly passed: boolean;
  readonly detail: string;
}

function describeHttpFailure(result: RestResult): string {
  const compact = result.bodyText.replace(/\s+/g, " ").trim().slice(0, 300);
  return compact.length > 0 ? `status=${result.status} body=${compact}` : `status=${result.status}`;
}

async function signUp(email: string): Promise<AuthSession> {
  const response = await fetch(`${CONFIG.supabaseUrl}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: CONFIG.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: `RlsCheck!${randomUUID()}` }),
  });

  const bodyText = await response.text();
  let payload: unknown = null;
  try {
    payload = JSON.parse(bodyText) as unknown;
  } catch {
    // Non-JSON body; handled below.
  }

  if (!response.ok) {
    throw new Error(`sign-up failed (${response.status}): ${bodyText.slice(0, 300)}`);
  }

  const candidate = (payload ?? {}) as { access_token?: unknown; user?: { id?: unknown } };
  if (typeof candidate.access_token !== "string" || typeof candidate.user?.id !== "string") {
    throw new Error(
      "Sign-up returned no session. Disable 'Confirm email' in Supabase Auth → Email provider.",
    );
  }

  return { accessToken: candidate.access_token, userId: candidate.user.id };
}

async function rest(path: string, options: RestOptions): Promise<RestResult> {
  const response = await fetch(`${CONFIG.supabaseUrl}/rest/v1/${path}`, {
    method: options.method,
    headers: {
      apikey: CONFIG.publishableKey,
      Authorization: `Bearer ${options.token}`,
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
    body: options.body,
  });

  return { status: response.status, ok: response.ok, bodyText: await response.text() };
}

function parseJsonArray(bodyText: string): unknown[] {
  try {
    const payload: unknown = JSON.parse(bodyText) as unknown;
    return Array.isArray(payload) ? payload : [];
  } catch {
    return [];
  }
}

function containsMissingTableError(bodyText: string): boolean {
  return /PGRST205|42P01|Could not find the table|does not exist/i.test(bodyText);
}

async function main(): Promise<void> {
  const suffix = randomUUID().slice(0, 8);
  const userA = await signUp(`rls-check-a-${suffix}@example.test`);
  const userB = await signUp(`rls-check-b-${suffix}@example.test`);

  const results: CheckResult[] = [];
  const hints: string[] = [];

  // 1. User A inserts a case owned by themselves.
  const insertResult = await rest("cases", {
    method: "POST",
    token: userA.accessToken,
    body: JSON.stringify({
      owner_id: userA.userId,
      title: `RLS probe ${suffix}`,
      is_synthetic: true,
    }),
    headers: { Prefer: "return=representation" },
  });
  const insertedRows = parseJsonArray(insertResult.bodyText);
  const firstRow = insertedRows[0] as { id?: unknown } | undefined;
  const caseId = typeof firstRow?.id === "string" ? firstRow.id : null;

  if (insertResult.status === 201 && caseId !== null) {
    results.push({ check: "A inserts own case", passed: true, detail: `status=${insertResult.status}` });
  } else {
    results.push({
      check: "A inserts own case",
      passed: false,
      detail: describeHttpFailure(insertResult),
    });
    if (containsMissingTableError(insertResult.bodyText) || insertResult.status === 404) {
      hints.push(
        "The Data API cannot see public.cases. Apply supabase/migrations/0001_init.sql in the Supabase SQL editor for the project in NEXT_PUBLIC_SUPABASE_URL, then re-run.",
      );
    }
    if (insertResult.status === 401 || insertResult.status === 403) {
      hints.push(
        "Permission denied: confirm 0001_init.sql ran completely (including the GRANT statements) and that the publishable key belongs to the same project.",
      );
    }
  }

  if (caseId !== null) {
    // 2. User B must not see user A's case.
    const readResult = await rest(`cases?id=eq.${caseId}&select=id`, {
      method: "GET",
      token: userB.accessToken,
    });
    const visibleToB = parseJsonArray(readResult.bodyText);
    results.push({
      check: "B cannot read A's case",
      passed: readResult.ok && visibleToB.length === 0,
      detail: `status=${readResult.status}, rows=${visibleToB.length}`,
    });

    // 3. User B must not insert a case owned by user A.
    const spoofResult = await rest("cases", {
      method: "POST",
      token: userB.accessToken,
      body: JSON.stringify({
        owner_id: userA.userId,
        title: `RLS spoof ${suffix}`,
        is_synthetic: true,
      }),
    });
    results.push({
      check: "B cannot create a case owned by A",
      passed: spoofResult.status === 403,
      detail: `status=${spoofResult.status}`,
    });

    // 4. User A deletes their own case.
    const deleteResult = await rest(`cases?id=eq.${caseId}`, {
      method: "DELETE",
      token: userA.accessToken,
    });
    results.push({
      check: "A deletes own case",
      passed: deleteResult.ok,
      detail: `status=${deleteResult.status}`,
    });
  }

  report(results, hints);
}

function report(results: readonly CheckResult[], hints: readonly string[]): void {
  for (const result of results) {
    console.log(`${result.passed ? "PASS" : "FAIL"}  ${result.check} (${result.detail})`);
  }
  for (const hint of hints) {
    console.log(`HINT  ${hint}`);
  }
  const allPassed = results.length > 0 && results.every((result) => result.passed);
  console.log(allPassed ? "RLS_ISOLATION=PASS" : "RLS_ISOLATION=FAIL");
  process.exit(allPassed ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error("RLS check failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
