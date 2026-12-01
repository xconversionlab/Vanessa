"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { updateActionItemStatus } from "@/actions/search";

/** Completes the Follow-up Queue / Reminder Center / Action Center
 * (final phase, DL-029) — action_items.status had no UI transition
 * path before this. */
export function FollowUpItem({ id, title, companyName, dueDate }: { id: string; title: string; companyName: string | null; dueDate: string | null }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleComplete() {
    setError(null);
    startTransition(async () => {
      const result = await updateActionItemStatus(id, "completed");
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex items-start gap-2 p-2">
      <button
        type="button"
        onClick={handleComplete}
        disabled={isPending}
        aria-label={`Mark "${title}" complete`}
        className="mt-0.5 shrink-0 text-text-secondary hover:text-success disabled:opacity-50"
      >
        {isPending ? <CheckCircle2 className="h-4 w-4 animate-pulse text-success" aria-hidden="true" /> : <Circle className="h-4 w-4" aria-hidden="true" />}
      </button>
      <div className="min-w-0">
        <p className="text-sm text-text-primary">{title}</p>
        <p className="text-xs text-text-secondary">
          {companyName ?? "—"} {dueDate && `· due ${new Date(dueDate).toLocaleDateString()}`}
        </p>
        {error && (
          <p className="mt-1 text-xs text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
