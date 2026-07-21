import { RadarChart } from "@/components/coaching/radar-chart";
import { COACHING_DIMENSION_LABELS } from "@/types/coaching";
import type { CoachingReport } from "@/types/coaching";

/**
 * The full call scorecard (Module 9). Every score ships with its AI
 * explanation — "never display only numbers" is enforced structurally:
 * ScoreRow always renders the explanation text, never just the number.
 * Facts vs AI Interpretation vs Recommendation are visually distinct
 * sections, matching the project's established Facts/AI separation
 * (Section 3) applied here to coaching content specifically.
 */
export function Scorecard({ report }: { report: CoachingReport }) {
  const dimensionScores = Object.fromEntries(report.scores.map((s) => [s.dimension, s.score]));

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <div className="flex flex-col items-center gap-3 rounded-[8px] border border-border bg-surface p-5">
          <RadarChart scores={dimensionScores} />
          <div className="text-center">
            <p className="text-3xl font-bold text-text-primary">{report.summary.overall_score}/10</p>
            <p className="text-sm text-text-secondary">Overall score</p>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="rounded-[8px] border border-border bg-surface p-5">
            <h3 className="mb-3 text-sm font-semibold text-text-primary">Facts</h3>
            <div className="flex flex-col gap-1 text-sm">
              {report.companyName && (
                <p>
                  <span className="text-text-secondary">Company: </span>
                  <span className="text-text-primary">{report.companyName}</span>
                </p>
              )}
              {report.contactName && (
                <p>
                  <span className="text-text-secondary">Contact: </span>
                  <span className="text-text-primary">{report.contactName}</span>
                </p>
              )}
              <p>
                <span className="text-text-secondary">Date: </span>
                <span className="text-text-primary">{new Date(report.occurredAt).toLocaleString()}</span>
              </p>
              {report.outcome && (
                <p>
                  <span className="text-text-secondary">Outcome: </span>
                  <span className="text-text-primary">{report.outcome.replace(/_/g, " ")}</span>
                </p>
              )}
            </div>
          </div>

          {(report.summary.best_moment || report.summary.missed_opportunity) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {report.summary.best_moment && (
                <div className="rounded-[8px] border border-success/30 bg-success/5 p-4">
                  <p className="text-xs font-medium text-success">Best moment</p>
                  <p className="mt-1 text-sm text-text-primary">{report.summary.best_moment}</p>
                </div>
              )}
              {report.summary.missed_opportunity && (
                <div className="rounded-[8px] border border-warning/30 bg-warning/5 p-4">
                  <p className="text-xs font-medium text-warning">Missed opportunity</p>
                  <p className="mt-1 text-sm text-text-primary">{report.summary.missed_opportunity}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-[8px] border border-ai/30 bg-ai/5 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary">AI Interpretation &amp; Recommendation</h3>
          <span className="rounded-full bg-ai/15 px-2 py-0.5 text-xs font-medium text-ai">AI</span>
        </div>
        <p className="text-sm text-text-primary">{report.summary.specific_coaching}</p>
      </div>

      <div>
        <h3 className="mb-3 text-sm font-semibold text-text-primary">Dimension breakdown</h3>
        <div className="flex flex-col gap-2">
          {report.scores.map((s) => (
            <ScoreRow key={s.dimension} score={s} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ScoreRow({ score }: { score: CoachingReport["scores"][number] }) {
  return (
    <div className="rounded-[8px] border border-border bg-surface p-4">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-sm font-medium text-text-primary">{COACHING_DIMENSION_LABELS[score.dimension]}</span>
        <span className="text-sm font-semibold text-text-primary">{score.score}/10</span>
      </div>
      <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
        <div className="h-full rounded-full bg-accent-primary" style={{ width: `${score.score * 10}%` }} />
      </div>
      {/* Never display only numbers — explanation always shown. */}
      <p className="text-sm text-text-secondary">{score.explanation}</p>
      {score.suggestion && (
        <p className="mt-1.5 text-sm text-ai">
          <span className="font-medium">Suggestion: </span>
          {score.suggestion}
        </p>
      )}
    </div>
  );
}
