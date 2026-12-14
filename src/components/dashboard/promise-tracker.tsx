"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updatePromiseStatus } from "@/actions/memory";
import { CheckCircle2, Clock3 } from "lucide-react";
import type { CommandCenterData } from "@/actions/search";

export function PromiseTracker({ promises }: { promises: CommandCenterData["outstandingPromises"] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const remaining = promises.filter(p => !completed.includes(p.id));
  async function fulfill(id: string) {
    setBusy(id);
    setError(null);
    try {
      const result = await updatePromiseStatus(id, "fulfilled");
      if (!result.success) setError(result.error);
      else { setCompleted(prev => [...prev, id]); router.refresh(); }
    } catch { setError("Couldn't update this promise. Try again."); }
    finally { setBusy(null); }
  }
  return <div className="space-y-1">
    {error && <p role="alert" className="rounded-lg bg-danger/10 p-2 text-sm text-danger">{error}</p>}
    {!remaining.length && <p className="py-5 text-sm text-text-secondary">No outstanding commitments in this list.</p>}
    {remaining.map(p => <div key={p.id} className="flex items-start justify-between gap-3 border-b border-border py-3 last:border-b-0">
      <div className="min-w-0">
        <p className="break-words text-sm font-medium">{p.text}</p>
        <p className="mt-1 text-xs text-text-secondary">{p.companyName ?? "Unlinked company"} · {p.direction === "made" ? "You promised" : "They promised"}</p>
        {p.dueDate && <p className="mt-1 flex items-center gap-1 text-xs text-warning"><Clock3 size={13}/> Due {p.dueDate}</p>}
      </div>
      <button type="button" disabled={busy !== null} onClick={() => fulfill(p.id)} aria-label={`Mark promise "${p.text}" fulfilled`} className="flex shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-2 text-xs font-medium text-success hover:bg-success/10 disabled:opacity-50"><CheckCircle2 size={15}/><span className="hidden sm:inline">{busy === p.id ? "Saving…" : "Fulfill"}</span></button>
    </div>)}
  </div>;
}
