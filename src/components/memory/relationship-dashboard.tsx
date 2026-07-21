import { TrendingUp, TrendingDown, Minus, Clock, Users } from "lucide-react";
import { PromiseList } from "@/components/memory/promise-list";
import type { RelationshipDashboardData } from "@/types/memory";

const TREND_ICON = { improving: TrendingUp, declining: TrendingDown, stable: Minus, insufficient_data: Minus };
const TREND_TONE = { improving: "text-success", declining: "text-danger", stable: "text-text-secondary", insufficient_data: "text-text-secondary" };
const TREND_LABEL = { improving: "Improving", declining: "Declining", stable: "Stable", insufficient_data: "Not enough data" };

/** Relationship Dashboard (Module 10) — every number ships with an
 * explanation, matching this project's established Facts/AI
 * separation applied to relationship health specifically. */
export function RelationshipDashboard({ data }: { data: RelationshipDashboardData }) {
  const TrendIcon = TREND_ICON[data.trend];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-[8px] border border-border bg-surface p-4">
          <p className="text-xs text-text-secondary">Relationship score</p>
          <p className="mt-1 text-xl font-bold text-text-primary">
            {data.currentScore ?? "—"}
            {data.previousScore !== null && <span className="text-sm font-normal text-text-secondary"> (was {data.previousScore})</span>}
          </p>
        </div>
        <div className="rounded-[8px] border border-border bg-surface p-4">
          <p className="text-xs text-text-secondary">Trend</p>
          <p className={`mt-1 flex items-center gap-1 text-xl font-bold ${TREND_TONE[data.trend]}`}>
            <TrendIcon className="h-4 w-4" aria-hidden="true" />
            {TREND_LABEL[data.trend]}
          </p>
        </div>
        <div className="rounded-[8px] border border-border bg-surface p-4">
          <p className="text-xs text-text-secondary">Days since last contact</p>
          <p className="mt-1 text-xl font-bold text-text-primary">{data.daysSinceLastInteraction ?? "—"}</p>
        </div>
        <div className="rounded-[8px] border border-border bg-surface p-4">
          <p className="text-xs text-text-secondary">Outstanding follow-ups</p>
          <p className="mt-1 text-xl font-bold text-text-primary">{data.outstandingFollowUps}</p>
        </div>
      </div>

      {data.latestScoreExplanation && (
        <div className="rounded-[8px] border border-ai/30 bg-ai/5 p-4">
          <p className="text-xs font-medium text-ai">AI explanation — next best action</p>
          <p className="mt-1 text-sm text-text-primary">{data.latestScoreExplanation}</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-text-primary">
            <Clock className="h-4 w-4" aria-hidden="true" />
            Outstanding promises
          </h2>
          <PromiseList promises={data.outstandingPromises} />
        </section>

        <section>
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-text-primary">
            <Users className="h-4 w-4" aria-hidden="true" />
            Decision makers
          </h2>
          {data.decisionMakers.length === 0 ? (
            <p className="text-sm text-text-secondary">No decision makers identified yet.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {data.decisionMakers.map((dm) => (
                <div key={dm.contactId} className="rounded-[8px] border border-border bg-surface p-3 text-sm">
                  <span className="font-medium text-text-primary">{dm.name}</span>
                  {dm.title && <span className="text-text-secondary"> · {dm.title}</span>}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <section>
          <h2 className="mb-3 text-sm font-semibold text-text-primary">Recent buying signals</h2>
          {data.recentBuyingSignals.length === 0 ? (
            <p className="text-sm text-text-secondary">None recorded yet.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {data.recentBuyingSignals.map((s, i) => (
                <li key={i} className="rounded-[6px] bg-success/5 px-3 py-2 text-sm text-text-primary">{s}</li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="mb-3 text-sm font-semibold text-text-primary">Recent objections</h2>
          {data.recentObjections.length === 0 ? (
            <p className="text-sm text-text-secondary">None recorded yet.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {data.recentObjections.map((o, i) => (
                <li key={i} className="rounded-[6px] bg-warning/5 px-3 py-2 text-sm text-text-primary">{o}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
