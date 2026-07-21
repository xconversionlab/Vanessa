"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle, Clock } from "lucide-react";
import { updatePromiseStatus } from "@/actions/memory";
import { cn } from "@/lib/utils/cn";
import type { PromiseRecord } from "@/types/memory";

/** Promise/Commitment Tracking (Module 10). Every promise is
 * individually markable — never silently resolved, always an explicit
 * user action (DL-021: "never allow silent history modification"). */
export function PromiseList({ promises }: { promises: PromiseRecord[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleUpdate(id: string, status: string) {
    startTransition(async () => {
      await updatePromiseStatus(id, status);
      router.refresh();
    });
  }

  if (promises.length === 0) {
    return <p className="text-sm text-text-secondary">No outstanding promises.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {promises.map((p) => (
        <div key={p.id} className="flex items-center justify-between rounded-[8px] border border-border bg-surface p-4">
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
          <div className="flex items-center gap-1">
            <button
              onClick={() => handleUpdate(p.id, "fulfilled")}
              disabled={isPending}
              title="Mark fulfilled"
              className={cn("rounded p-1.5 text-text-secondary hover:bg-success/10 hover:text-success")}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              onClick={() => handleUpdate(p.id, "broken")}
              disabled={isPending}
              title="Mark broken"
              className={cn("rounded p-1.5 text-text-secondary hover:bg-danger/10 hover:text-danger")}
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
