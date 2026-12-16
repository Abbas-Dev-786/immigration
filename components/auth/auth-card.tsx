import Link from "next/link";
import { ScaleIcon } from "lucide-react";

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { APP_NAME, SYNTHETIC_DATA_BANNER } from "@/lib/constants";

export interface AuthCardProps {
  readonly title: string;
  readonly description: string;
  readonly children: React.ReactNode;
  readonly footer: React.ReactNode;
}

export function AuthCard({ title, description, children, footer }: AuthCardProps) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 px-4 py-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <ScaleIcon className="size-5 text-primary" aria-hidden="true" />
            {APP_NAME}
          </Link>
          <p className="text-xs text-muted-foreground">{SYNTHETIC_DATA_BANNER}</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent>{children}</CardContent>
          <CardFooter className="text-sm text-muted-foreground">{footer}</CardFooter>
        </Card>
      </div>
    </main>
  );
}
