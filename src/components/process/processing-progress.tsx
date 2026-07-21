import { Loader2, Circle } from "lucide-react";

const STAGES = [
  { key: "validate", label: "Validating input" },
  { key: "context", label: "Loading company history" },
  { key: "call_analysis", label: "Analyzing the call" },
  { key: "relationship", label: "Updating relationship score" },
  { key: "email_coaching", label: "Generating follow-ups and coaching" },
  { key: "save", label: "Saving everything" },
] as const;

/**
 * Static progress display shown while processCall() is in flight.
 * Phase 1 has no streaming/incremental status from the Server Action
 * itself (docs/Architecture.md Section 5's "Background processing" —
 * one synchronous call), so this shows the contract's stages as a
 * single in-progress animation rather than claiming per-stage live
 * status it can't actually report yet.
 */
export function ProcessingProgress() {
  return (
    <div className="flex flex-col gap-3 rounded-[8px] border border-border bg-surface p-6">
      <div className="flex items-center gap-3">
        <Loader2 className="h-5 w-5 animate-spin text-accent-primary" aria-hidden="true" />
        <p className="text-sm font-medium text-text-primary">Processing your call…</p>
      </div>
      <ul className="flex flex-col gap-2 pl-8">
        {STAGES.map((stage) => (
          <li key={stage.key} className="flex items-center gap-2 text-sm text-text-secondary">
            <Circle className="h-3 w-3 shrink-0" aria-hidden="true" />
            {stage.label}
          </li>
        ))}
      </ul>
      <p className="pl-8 text-xs text-text-secondary">
        This usually takes 10-30 seconds for a typical call.
      </p>
    </div>
  );
}
