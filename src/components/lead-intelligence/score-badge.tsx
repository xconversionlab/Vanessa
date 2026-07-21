import { cn } from "@/lib/utils/cn";
import type { ScoredMetric } from "@/lib/lead-intelligence/scoring";

const LABEL_TONE: Record<ScoredMetric["label"], string> = {
  high: "bg-success/15 text-success",
  medium: "bg-warning/15 text-warning",
  low: "bg-text-secondary/15 text-text-secondary",
};

/** A score that always ships with its explanation on hover/expand —
 * "never display unexplained numbers" (Module 11). */
export function ScoreBadge({ label, metric }: { label: string; metric: ScoredMetric }) {
  return (
    <div className="group relative flex flex-col gap-1 rounded-[8px] border border-border bg-surface p-3">
      <span className="text-xs text-text-secondary">{label}</span>
      <div className="flex items-center gap-2">
        <span className="text-lg font-bold text-text-primary">{metric.score}</span>
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium capitalize", LABEL_TONE[metric.label])}>
          {metric.label}
        </span>
      </div>
      <p className="text-xs text-text-secondary">{metric.explanation}</p>
    </div>
  );
}
