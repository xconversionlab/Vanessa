import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import type { LeadIntelligenceSummary } from "@/actions/lead-intelligence";

const LABEL_TONE: Record<string, string> = {
  high: "bg-success/15 text-success",
  medium: "bg-warning/15 text-warning",
  low: "bg-text-secondary/15 text-text-secondary",
};

/** Lead Intelligence Dashboard's ranked list (Module 11) — sorted by
 * Priority (already computed server-side), every score shown with its
 * label, full explanation available on the company's own page. */
export function LeadList({ summaries }: { summaries: LeadIntelligenceSummary[] }) {
  if (summaries.length === 0) {
    return <p className="py-8 text-center text-sm text-text-secondary">No companies yet.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {summaries.map((s) => (
        <Link
          key={s.company.id}
          href={`/leads/${s.company.id}`}
          className="flex items-center justify-between rounded-[8px] border border-border bg-surface p-4 hover:border-accent-primary/50"
        >
          <div>
            <p className="font-medium text-text-primary">{s.company.name}</p>
            <p className="text-sm text-text-secondary">
              {s.company.city ? `${s.company.city}, ${s.company.state ?? ""}` : "Location unknown"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium capitalize", LABEL_TONE[s.priority.label])}>
              {s.priority.label} priority
            </span>
            <span className="text-sm font-semibold text-text-primary">{s.priority.score}</span>
          </div>
        </Link>
      ))}
    </div>
  );
}
