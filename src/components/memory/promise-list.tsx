"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle, Clock } from "lucide-react";
import { updatePromiseStatus } from "@/actions/memory";
import { FormError } from "@/components/ui/form-error";
import { cn } from "@/lib/utils/cn";
import type { PromiseRecord } from "@/types/memory";

/** Promise/Commitment Tracking (Module 10). Every promise is
 * individually markable — never silently resolved, always an explicit
 * user action (DL-021: "never allow silent history modification"). */
export function PromiseList({ promises }: { promises: PromiseRecord[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleUpdate(id: string, status: string) {
    setError(null);
    startTransition(async () => {
      const result = await updatePromiseStatus(id, status);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  if (promises.length === 0) {
    return <p className="text-sm text-text-secondary">No outstanding promises.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <FormError message={error} />
      {promises.map((p) => (
        <div
          key={p.id}
          className="flex flex-col gap-2 rounded-[8px] border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <div>
              <p className="text-sm text-text-primary">{p.text}</p>
              <p className="text-xs text-text-secondary">
                {p.direction === "made" ? "You promised" : "They promised"} ·{" "}
                {new Date(p.created_at).toLocaleDateString()}
                {p.due_date && ` · due ${new Date(p.due_date).toLocaleDateString()}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => handleUpdate(p.id, "fulfilled")}
              disabled={isPending}
              title="Mark fulfilled"
              aria-label={`Mark promise "${p.text}" fulfilled`}
              className={cn("rounded p-1.5 text-text-secondary hover:bg-success/10 hover:text-success disabled:opacity-50")}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleUpdate(p.id, "broken")}
              disabled={isPending}
              title="Mark broken"
              aria-label={`Mark promise "${p.text}" broken`}
              className={cn("rounded p-1.5 text-text-secondary hover:bg-danger/10 hover:text-danger disabled:opacity-50")}
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
