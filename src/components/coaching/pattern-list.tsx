import { TrendingUp, AlertTriangle } from "lucide-react";
import type { CoachingPattern } from "@/types/coaching";

/** Evidence-based pattern display (Module 9). Every pattern shown
 * carries its evidence count/sample size visibly — "never invent
 * patterns" means the reader can always see exactly how much evidence
 * backs the claim, not just trust a label (DL-019). */
export function PatternList({ patterns }: { patterns: CoachingPattern[] }) {
  if (patterns.length === 0) {
    return (
      <p className="text-sm text-text-secondary">
        Not enough call history yet to detect reliable patterns — keep processing calls and
        patterns will appear here once there&apos;s enough evidence.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {patterns.map((p) => (
        <div
          key={p.id}
          className={`flex items-start gap-3 rounded-[8px] border p-4 ${
            p.kind === "strength" ? "border-success/30 bg-success/5" : "border-warning/30 bg-warning/5"
          }`}
        >
          {p.kind === "strength" ? (
            <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          )}
          <div>
            <p className="text-sm font-medium text-text-primary">{p.label}</p>
            <p className="mt-0.5 text-sm text-text-secondary">{p.description}</p>
            <p className="mt-1 text-xs text-text-secondary">
              Evidence: {p.evidenceCount} of last {p.sampleSize} calls
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
