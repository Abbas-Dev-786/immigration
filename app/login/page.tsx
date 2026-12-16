import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { getOptionalUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getOptionalUser();
  if (user !== null) redirect("/cases");

  const params = await searchParams;
  const nextParam = typeof params.next === "string" ? params.next : null;

  return (
    <AuthCard
      title="Sign in"
      description="Access your synthetic case workspace."
      footer={
        <>
          New to IdentityGraph?{" "}
          <Link href="/signup" className="font-medium text-foreground underline underline-offset-4">
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm nextPath={nextParam} />
    </AuthCard>
  );
}
