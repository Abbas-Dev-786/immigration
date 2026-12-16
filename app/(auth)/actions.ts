"use server";

/**
 * Supabase email + password authentication server actions.
 * Sessions are persisted as cookies by `@supabase/ssr`; identity is verified
 * with `getClaims()` in `lib/auth.ts`.
 */

import { redirect } from "next/navigation";
import { z } from "zod";

import { errorFormState, type AuthFormState } from "@/app/(auth)/form-state";
import { mapAuthErrorMessage } from "@/lib/auth/messages";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { MAX_EMAIL_LENGTH, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/constants";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const credentialsSchema = z.object({
  email: z
    .email("Enter a valid email address.")
    .max(MAX_EMAIL_LENGTH, `Email must be at most ${MAX_EMAIL_LENGTH} characters.`),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
    .max(MAX_PASSWORD_LENGTH, `Password must be at most ${MAX_PASSWORD_LENGTH} characters.`),
});

function readFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function parseCredentials(formData: FormData): { ok: true; email: string; password: string } | { ok: false; message: string } {
  const parsed = credentialsSchema.safeParse({
    email: readFormString(formData, "email").trim(),
    password: readFormString(formData, "password"),
  });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Enter a valid email and password." };
  }
  return { ok: true, email: parsed.data.email, password: parsed.data.password };
}

export async function loginAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const credentials = parseCredentials(formData);
  if (!credentials.ok) return errorFormState(credentials.message);

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: credentials.email,
    password: credentials.password,
  });
  if (error) return errorFormState(mapAuthErrorMessage(error.message));

  redirect(safeRedirectPath(readFormString(formData, "next")));
}

export async function signupAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const credentials = parseCredentials(formData);
  if (!credentials.ok) return errorFormState(credentials.message);

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signUp({
    email: credentials.email,
    password: credentials.password,
  });
  if (error) return errorFormState(mapAuthErrorMessage(error.message));

  if (data.session === null) {
    return errorFormState("Check your email to confirm your account, then sign in.");
  }

  redirect("/cases");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  redirect("/login");
}
