"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, RefreshCw } from "lucide-react";
import { generateDailyBrief } from "@/actions/daily-brief";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import type { DailyBrief } from "@/actions/daily-brief";

/** Sales Manager Agent's Daily Brief (final phase, DL-029 — Module
 * 13's remaining scope). Manual trigger in Phase 1, matching the
 * Master Spec's original design (Section 12's Module 12 description). */
export function DailyBriefCard({ initialBrief }: { initialBrief: DailyBrief | null }) {
  const router = useRouter();
  const [brief, setBrief] = useState(initialBrief);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleGenerate() {
    setError(null);
    startTransition(async () => {
      const result = await generateDailyBrief();
      if (!result.success) {
        setError(result.error);
        return;
      }
      setBrief(result.data);
      router.refresh();
    });
  }

  if (!brief) {
    return (
      <div className="rounded-[8px] border border-ai/30 bg-ai/5 p-5">
        <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-text-primary">
          <Sparkles className="h-4 w-4 text-ai" aria-hidden="true" />
          Today&apos;s brief
        </div>
        <p className="mb-3 text-sm text-text-secondary">
          Generate a morning summary of your priorities, hot leads, and recommendations.
        </p>
        <FormError message={error} />
        <Button size="sm" onClick={handleGenerate} isLoading={isPending}>
          Generate today&apos;s brief
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-[8px] border border-ai/30 bg-ai/5 p-5">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-text-primary">
          <Sparkles className="h-4 w-4 text-ai" aria-hidden="true" />
          Today&apos;s brief
        </div>
        <button
          onClick={handleGenerate}
          disabled={isPending}
          aria-label="Regenerate today's brief"
          className="text-text-secondary hover:text-accent-primary"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isPending ? "animate-spin" : ""}`} aria-hidden="true" />
        </button>
      </div>
      <FormError message={error} />
      <p className="text-sm text-text-primary">{brief.full_brief}</p>
      {Array.isArray(brief.recommendations) && brief.recommendations.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1">
          {(brief.recommendations as string[]).map((r, i) => (
            <li key={i} className="text-sm text-text-secondary">• {r}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
