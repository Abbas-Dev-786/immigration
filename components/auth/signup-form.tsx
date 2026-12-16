"use client";

import { useActionState } from "react";
import { Loader2Icon } from "lucide-react";

import { signupAction } from "@/app/(auth)/actions";
import { INITIAL_AUTH_STATE } from "@/app/(auth)/form-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MIN_PASSWORD_LENGTH } from "@/lib/constants";

export function SignupForm() {
  const [state, formAction, isPending] = useActionState(signupAction, INITIAL_AUTH_STATE);
  const hasError = state.status === "error";

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="signup-email">Email</Label>
        <Input
          id="signup-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="caseworker@example.test"
          aria-invalid={hasError || undefined}
          aria-describedby="signup-password-hint"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="signup-password">Password</Label>
        <Input
          id="signup-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          aria-invalid={hasError || undefined}
          aria-describedby="signup-password-hint"
        />
        <p id="signup-password-hint" className="text-xs text-muted-foreground">
          Use at least {MIN_PASSWORD_LENGTH} characters. This demo stores synthetic data only.
        </p>
      </div>

      <p role="alert" aria-live="polite" className="min-h-5 text-sm text-destructive">
        {hasError ? state.message : null}
      </p>

      <Button type="submit" disabled={isPending} className="w-full">
        {isPending ? (
          <>
            <Loader2Icon className="animate-spin" aria-hidden="true" />
            Creating account…
          </>
        ) : (
          "Create account"
        )}
      </Button>
    </form>
  );
}
