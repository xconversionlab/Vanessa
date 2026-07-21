"use client";

import { useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { getPreCallBrief } from "@/actions/lead-intelligence";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { PreCallBriefCard } from "@/components/lead-intelligence/pre-call-brief-card";
import type { PreCallBriefResult } from "@/lib/ai/schemas/pre-call-brief";

/** "What should I know before calling this company?" — the one
 * question this module answers (Module 11). Not cached (DL-024) —
 * always generates fresh right when it's needed. */
export function PreCallBriefTrigger({ companyId, contactId }: { companyId: string; contactId?: string | null }) {
  const [brief, setBrief] = useState<PreCallBriefResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleGenerate() {
    setError(null);
    startTransition(async () => {
      const result = await getPreCallBrief(companyId, contactId);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setBrief(result.data);
    });
  }

  if (brief) {
    return (
      <div className="flex flex-col gap-4">
        <PreCallBriefCard brief={brief} />
        <Button variant="secondary" size="sm" onClick={() => setBrief(null)} className="self-start">
          Close brief
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Button onClick={handleGenerate} isLoading={isPending}>
        <Sparkles className="h-4 w-4" aria-hidden="true" />
        Get pre-call brief
      </Button>
      <FormError message={error} />
    </div>
  );
}
