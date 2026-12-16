"use client";

import { useActionState } from "react";
import { Loader2Icon } from "lucide-react";

import { loginAction } from "@/app/(auth)/actions";
import { INITIAL_AUTH_STATE } from "@/app/(auth)/form-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MIN_PASSWORD_LENGTH } from "@/lib/constants";

export interface LoginFormProps {
  readonly nextPath: string | null;
}

export function LoginForm({ nextPath }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(loginAction, INITIAL_AUTH_STATE);
  const hasError = state.status === "error";

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={nextPath ?? ""} />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="login-email">Email</Label>
        <Input
          id="login-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="caseworker@example.test"
          aria-invalid={hasError || undefined}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="login-password">Password</Label>
        <Input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          aria-invalid={hasError || undefined}
        />
      </div>

      <p role="alert" aria-live="polite" className="min-h-5 text-sm text-destructive">
        {hasError ? state.message : null}
      </p>

      <Button type="submit" disabled={isPending} className="w-full">
        {isPending ? (
          <>
            <Loader2Icon className="animate-spin" aria-hidden="true" />
            Signing in…
          </>
        ) : (
          "Sign in"
        )}
      </Button>
    </form>
  );
}
