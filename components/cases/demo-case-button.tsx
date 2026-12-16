"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2Icon, SparklesIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useToastManager } from "@/components/ui/toast";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import type { DemoCaseResponse } from "@/lib/types";

export function DemoCaseButton() {
  const router = useRouter();
  const toastManager = useToastManager();
  const [isLoading, setIsLoading] = useState(false);

  async function handleLoadDemoCase() {
    if (isLoading) return;
    setIsLoading(true);
    try {
      const result = await apiRequest<DemoCaseResponse>("/api/demo-case", { method: "POST" });
      toastManager.add({
        title: "Demo case loaded",
        description: "Eight synthetic documents are ready in your workspace.",
        type: "success",
      });
      router.push(`/cases/${result.caseId}`);
    } catch (error) {
      toastManager.add({
        title: "Could not load the demo case",
        description:
          error instanceof ApiClientError ? error.message : "Try again in a moment.",
        type: "error",
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => void handleLoadDemoCase()}
      disabled={isLoading}
    >
      {isLoading ? (
        <>
          <Loader2Icon className="animate-spin" aria-hidden="true" />
          Loading demo…
        </>
      ) : (
        <>
          <SparklesIcon aria-hidden="true" />
          Load synthetic demo case
        </>
      )}
    </Button>
  );
}
