import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { getCoachingDashboard } from "@/actions/coaching";
import { TrendChart } from "@/components/coaching/trend-chart";
import { PatternList } from "@/components/coaching/pattern-list";
import { GoalTracker } from "@/components/coaching/goal-tracker";
import { buildTrendPoints } from "@/lib/coaching/trends";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Coaching — Vanessa" };

const TREND_LABELS: Record<string, string> = {
  improving: "Improving",
  declining: "Needs attention",
  stable: "Stable",
  insufficient_data: "Not enough data yet",
};

export default async function CoachingDashboardPage() {
  const result = await getCoachingDashboard();

  if (!result.success) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      </div>
    );
  }

  const stats = result.data;

  if (stats.totalCallsCoached === 0) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
        <h1 className="mb-6 text-xl font-bold text-text-primary">Coaching</h1>
        <div className="flex flex-col items-center gap-3 rounded-[8px] border border-border bg-surface py-16 text-center">
          <p className="text-text-primary">No coached calls yet.</p>
          <p className="max-w-sm text-sm text-text-secondary">
            Process a call transcript and Vanessa will generate a coaching
            scorecard automatically — this page fills in from there.
          </p>
          <Link href="/process">
            <Button size="sm">Process a call</Button>
          </Link>
        </div>
      </div>
    );
  }

  const trendPoints = buildTrendPoints(
    stats.recentReports.map((r) => ({
      interactionId: r.interactionId,
      occurredAt: r.occurredAt,
      summary: r.summary,
      scores: r.scores,
    }))
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-text-primary">Coaching</h1>
        <Link href="/coaching/history">
          <Button size="sm" variant="secondary">
            <History className="h-4 w-4" aria-hidden="true" />
            Full history
          </Button>
        </Link>
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatCard label="Calls coached" value={String(stats.totalCallsCoached)} />
        <StatCard label="Average score" value={stats.avgOverallScore !== null ? `${stats.avgOverallScore}/10` : "—"} />
        <StatCard label="Trend" value={TREND_LABELS[stats.trendDirection] ?? "—"} />
      </div>

      <section className="mb-6">
        <h2 className="mb-3 text-sm font-semibold text-text-primary">Score trend</h2>
        <div className="rounded-[8px] border border-border bg-surface p-4">
          <TrendChart points={trendPoints} />
        </div>
      </section>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-sm font-semibold text-text-primary">Strengths &amp; weaknesses</h2>
          <PatternList patterns={[...stats.strengths, ...stats.weaknesses]} />
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold text-text-primary">Goals</h2>
          <GoalTracker goals={stats.activeGoals} />
        </section>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-text-primary">Recent calls</h2>
        <div className="flex flex-col gap-2">
          {stats.recentReports.map((r) => (
            <Link
              key={r.interactionId}
              href={`/coaching/${r.interactionId}`}
              className="flex items-center justify-between rounded-[8px] border border-border bg-surface p-4 hover:border-accent-primary/50"
            >
              <div>
                <p className="font-medium text-text-primary">{r.companyName ?? "Unknown company"}</p>
                <p className="text-sm text-text-secondary">{new Date(r.occurredAt).toLocaleDateString()}</p>
              </div>
              <span className="rounded-full bg-accent-primary/15 px-2.5 py-1 text-sm font-medium text-accent-primary">
                {r.summary.overall_score}/10
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[8px] border border-border bg-surface p-4">
      <p className="text-xs text-text-secondary">{label}</p>
      <p className="mt-1 text-xl font-bold text-text-primary">{value}</p>
    </div>
  );
}
