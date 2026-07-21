import Link from "next/link";
import type { PipelineSummary as PipelineSummaryType } from "@/actions/search";

const STAGE_LABELS: Record<string, string> = {
  raw: "Raw", researched: "Researched", contacted: "Contacted", engaged: "Engaged",
  qualified: "Qualified", proposal_sent: "Proposal sent", negotiating: "Negotiating",
  won: "Won", lost: "Lost", churned: "Churned", inactive: "Inactive",
};

/** Pipeline Summary (final phase, Phase 2) — deterministic company
 * counts per lead stage, zero AI. */
export function PipelineSummary({ stages }: { stages: PipelineSummaryType[] }) {
  if (stages.length === 0) {
    return <p className="text-sm text-text-secondary">No companies yet.</p>;
  }

  const total = stages.reduce((sum, s) => sum + s.count, 0);

  return (
    <div className="flex flex-col gap-2">
      {stages.map((s) => (
        <Link key={s.stage} href={`/companies?leadStage=${s.stage}`} className="flex items-center gap-3">
          <span className="w-28 shrink-0 text-xs text-text-secondary">{STAGE_LABELS[s.stage] ?? s.stage}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-elevated">
            <div className="h-full rounded-full bg-accent-primary" style={{ width: `${(s.count / total) * 100}%` }} />
          </div>
          <span className="w-6 shrink-0 text-right text-xs text-text-primary">{s.count}</span>
        </Link>
      ))}
    </div>
  );
}
