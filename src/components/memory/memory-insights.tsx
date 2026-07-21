import { AlertTriangle, MessageSquareWarning, Zap, Moon, Flame } from "lucide-react";
import type { MemoryInsights as MemoryInsightsType } from "@/types/memory";

/** Deterministic Insights (Module 10) — every card here is a direct
 * aggregation of accumulated evidence, computed in
 * src/lib/memory/insights.ts. Never AI-generated (DL-021). */
export function MemoryInsights({ insights }: { insights: MemoryInsightsType }) {
  const hasAnyData =
    insights.frequentlyDelayedFollowUps.length > 0 ||
    insights.mostCommonObjections.length > 0 ||
    insights.fastestRespondingCompanies.length > 0 ||
    insights.longestInactiveRelationships.length > 0 ||
    insights.mostEngagedCompanies.length > 0;

  if (!hasAnyData) {
    return (
      <p className="py-8 text-center text-sm text-text-secondary">
        Not enough accumulated history yet to surface insights — keep processing calls.
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <InsightCard icon={AlertTriangle} tone="warning" title="Frequently delayed follow-ups">
        {insights.frequentlyDelayedFollowUps.length === 0 ? (
          <Empty />
        ) : (
          insights.frequentlyDelayedFollowUps.slice(0, 5).map((f) => (
            <Row key={f.companyId} label={f.companyName} value={`${f.overdueCount} overdue`} />
          ))
        )}
      </InsightCard>

      <InsightCard icon={MessageSquareWarning} tone="warning" title="Most common objections">
        {insights.mostCommonObjections.length === 0 ? (
          <Empty />
        ) : (
          insights.mostCommonObjections.slice(0, 5).map((o, i) => (
            <Row key={i} label={o.text} value={`${o.count}×`} />
          ))
        )}
      </InsightCard>

      <InsightCard icon={Zap} tone="success" title="Fastest responding companies">
        {insights.fastestRespondingCompanies.length === 0 ? (
          <Empty />
        ) : (
          insights.fastestRespondingCompanies.slice(0, 5).map((f) => (
            <Row key={f.companyId} label={f.companyName} value={`${f.avgResponseDays}d avg`} />
          ))
        )}
      </InsightCard>

      <InsightCard icon={Moon} tone="neutral" title="Longest inactive relationships">
        {insights.longestInactiveRelationships.length === 0 ? (
          <Empty />
        ) : (
          insights.longestInactiveRelationships.slice(0, 5).map((r) => (
            <Row key={r.companyId} label={r.companyName} value={`${r.daysSinceLastContact}d ago`} />
          ))
        )}
      </InsightCard>

      <InsightCard icon={Flame} tone="success" title="Most engaged companies">
        {insights.mostEngagedCompanies.length === 0 ? (
          <Empty />
        ) : (
          insights.mostEngagedCompanies.slice(0, 5).map((c) => (
            <Row key={c.companyId} label={c.companyName} value={`${c.interactionCount} touches`} />
          ))
        )}
      </InsightCard>
    </div>
  );
}

function InsightCard({
  icon: Icon,
  tone,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: "warning" | "success" | "neutral";
  title: string;
  children: React.ReactNode;
}) {
  const toneClass = tone === "warning" ? "text-warning" : tone === "success" ? "text-success" : "text-text-secondary";
  return (
    <div className="rounded-[8px] border border-border bg-surface p-4">
      <div className={`mb-3 flex items-center gap-1.5 text-sm font-semibold ${toneClass}`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
        {title}
      </div>
      <div className="flex flex-col gap-1.5">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="truncate text-text-primary">{label}</span>
      <span className="shrink-0 text-text-secondary">{value}</span>
    </div>
  );
}

function Empty() {
  return <p className="text-sm text-text-secondary">None yet</p>;
}
