"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { runEmailQueue } from "@/actions/email";
import { Button } from "@/components/ui/button";

/** Manual queue trigger (Module 8) — the cron endpoint processes every
 * user's queue every 5 minutes; this lets a user force it now instead
 * of waiting, without needing a second background-job mechanism. */
export function ProcessQueueButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [lastResult, setLastResult] = useState<string | null>(null);

  function handleClick() {
    setLastResult(null);
    startTransition(async () => {
      const result = await runEmailQueue();
      if (result.success) {
        setLastResult(`Sent ${result.data.sent}, ${result.data.failed} will retry, ${result.data.deadLettered} failed`);
        router.refresh();
      } else {
        setLastResult(result.error);
      }
    });
  }

  return (
    <div className="flex items-center gap-2">
      <Button size="sm" variant="secondary" onClick={handleClick} isLoading={isPending}>
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        Send queued now
      </Button>
      {lastResult && <span className="text-xs text-text-secondary">{lastResult}</span>}
    </div>
  );
}
