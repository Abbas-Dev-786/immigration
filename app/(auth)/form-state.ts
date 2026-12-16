/**
 * Shared state shape for the auth server actions and their client forms.
 * Lives outside the `"use server"` module because server-action files may only
 * export async functions.
 */

export interface AuthFormState {
  readonly status: "idle" | "error";
  readonly message: string | null;
}

export const INITIAL_AUTH_STATE: AuthFormState = { status: "idle", message: null };

export function errorFormState(message: string): AuthFormState {
  return { status: "error", message };
}
