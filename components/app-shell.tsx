import Link from "next/link";
import { LogOutIcon, ScaleIcon, ShieldAlertIcon } from "lucide-react";

import { signOutAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { APP_NAME, SYNTHETIC_DATA_BANNER } from "@/lib/constants";
import type { AuthUser } from "@/lib/types";

export interface AppShellProps {
  readonly user: AuthUser;
  readonly children: React.ReactNode;
}

export function AppShell({ user, children }: AppShellProps) {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg"
      >
        Skip to main content
      </a>

      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/cases" className="flex items-center gap-2 font-semibold tracking-tight">
              <ScaleIcon className="size-5 text-primary" aria-hidden="true" />
              {APP_NAME}
            </Link>
            <nav aria-label="Primary">
              <Link
                href="/cases"
                className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                Cases
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden max-w-56 truncate text-sm text-muted-foreground sm:inline">
              {user.email ?? "Signed in"}
            </span>
            <form action={signOutAction}>
              <Button type="submit" variant="outline" size="sm">
                <LogOutIcon aria-hidden="true" />
                Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>

      <div
        role="note"
        className="border-b border-amber-300/70 bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
      >
        <span className="inline-flex items-center gap-2">
          <ShieldAlertIcon className="size-4" aria-hidden="true" />
          {SYNTHETIC_DATA_BANNER}
        </span>
      </div>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6"
      >
        {children}
      </main>
    </div>
  );
}
