"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, RefreshCw } from "lucide-react";
import { researchCompany } from "@/actions/lead-intelligence";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";

/** Lead Research trigger (Module 11). Proposed fact changes never
 * write directly — they flow through the existing approval workflow
 * (a note-channel interaction Module 7's approveCompanyUpdates already
 * knows how to handle, unchanged). AI-owned scores update immediately,
 * visible after router.refresh(). */
export function ResearchTrigger({ companyId, alreadyResearched }: { companyId: string; alreadyResearched: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleResearch(forceRefresh: boolean) {
    setError(null);
    startTransition(async () => {
      const result = await researchCompany(companyId, forceRefresh);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="secondary"
        size="sm"
        onClick={() => handleResearch(false)}
        isLoading={isPending}
      >
        {alreadyResearched ? <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> : <Search className="h-3.5 w-3.5" aria-hidden="true" />}
        {alreadyResearched ? "Refresh research" : "Research this company"}
      </Button>
      <FormError message={error} />
    </div>
  );
}
