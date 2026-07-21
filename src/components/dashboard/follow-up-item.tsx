"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { updateActionItemStatus } from "@/actions/search";

/** Completes the Follow-up Queue / Reminder Center / Action Center
 * (final phase, DL-029) — action_items.status had no UI transition
 * path before this. */
export function FollowUpItem({ id, title, companyName, dueDate }: { id: string; title: string; companyName: string | null; dueDate: string | null }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleComplete() {
    startTransition(async () => {
      await updateActionItemStatus(id, "completed");
      router.refresh();
    });
  }

  return (
    <div className="flex items-start gap-2 p-2">
      <button
        onClick={handleComplete}
        disabled={isPending}
        aria-label={`Mark "${title}" complete`}
        className="mt-0.5 shrink-0 text-text-secondary hover:text-success"
      >
        {isPending ? <CheckCircle2 className="h-4 w-4 animate-pulse text-success" aria-hidden="true" /> : <Circle className="h-4 w-4" aria-hidden="true" />}
      </button>
      <div>
        <p className="text-sm text-text-primary">{title}</p>
        <p className="text-xs text-text-secondary">
          {companyName ?? "—"} {dueDate && `· due ${new Date(dueDate).toLocaleDateString()}`}
        </p>
      </div>
    </div>
  );
}
