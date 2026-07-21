"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, RotateCcw } from "lucide-react";
import { rollbackImport } from "@/actions/import";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import type { LeadImport } from "@/types/lead-import";

const STATUS_TONE: Record<string, string> = {
  pending: "bg-surface-elevated text-text-secondary",
  processing: "bg-accent-primary/15 text-accent-primary",
  completed: "bg-success/15 text-success",
  failed: "bg-danger/15 text-danger",
};

/** Audit log view (DL-010) — every import ever run, with the rollback
 * affordance for reverting one's created companies. */
export function ImportHistory({ imports }: { imports: LeadImport[] }) {
  return (
    <div className="flex flex-col gap-2">
      {imports.map((imp) => (
        <ImportHistoryRow key={imp.id} importRow={imp} />
      ))}
    </div>
  );
}

function ImportHistoryRow({ importRow }: { importRow: LeadImport }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleRollback() {
    startTransition(async () => {
      await rollbackImport(importRow.id);
      router.refresh();
    });
  }

  return (
    <div className="flex items-center justify-between rounded-[8px] border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        <FileText className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium text-text-primary">{importRow.file_name}</p>
          <p className="text-xs text-text-secondary">
            {new Date(importRow.created_at).toLocaleDateString()} ·{" "}
            {importRow.imported_count} imported · {importRow.skipped_count} skipped ·{" "}
            {importRow.error_count} failed
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-xs font-medium",
            STATUS_TONE[importRow.status] ?? STATUS_TONE.pending
          )}
        >
          {importRow.status}
        </span>

        {importRow.status === "completed" && importRow.imported_count > 0 && (
          confirming ? (
            <div className="flex items-center gap-2">
              <Button variant="danger" size="sm" isLoading={isPending} onClick={handleRollback}>
                Confirm undo
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={isPending}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Undo
            </Button>
          )
        )}
      </div>
    </div>
  );
}
