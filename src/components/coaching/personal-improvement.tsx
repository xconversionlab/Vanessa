import { TrendingUp, TrendingDown, Minus, Target } from "lucide-react";
import { COACHING_DIMENSION_LABELS } from "@/types/coaching";
import type { PersonalImprovement as PersonalImprovementType } from "@/types/coaching";

/** Personal Improvement section (Module 9) — what improved, regressed,
 * stayed consistent, best/worst habit, next objective, and one
 * concrete action — all derived deterministically from this call vs.
 * the previous one (DL-019: no AI call, no invented insight). */
export function PersonalImprovement({ improvement }: { improvement: PersonalImprovementType }) {
  const isFirstCall = improvement.deltas.every((d) => d.direction === "first_call");

  if (isFirstCall) {
    return (
      <div className="rounded-[8px] border border-border bg-surface p-5 text-sm text-text-secondary">
        This is the first coached call for this company — personal improvement tracking starts from the next one.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <ChangeList title="Improved" items={improvement.improved} icon={TrendingUp} tone="success" />
        <ChangeList title="Regressed" items={improvement.regressed} icon={TrendingDown} tone="danger" />
        <ChangeList title="Consistent" items={improvement.consistent} icon={Minus} tone="neutral" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {improvement.bestHabit && (
          <div className="rounded-[8px] border border-success/30 bg-success/5 p-4">
            <p className="text-xs font-medium text-success">Best habit</p>
            <p className="mt-1 text-sm text-text-primary">
              {COACHING_DIMENSION_LABELS[improvement.bestHabit.dimension]} — {improvement.bestHabit.currentScore}/10
            </p>
          </div>
        )}
        {improvement.worstHabit && (
          <div className="rounded-[8px] border border-warning/30 bg-warning/5 p-4">
            <p className="text-xs font-medium text-warning">Worst habit</p>
            <p className="mt-1 text-sm text-text-primary">
              {COACHING_DIMENSION_LABELS[improvement.worstHabit.dimension]} — {improvement.worstHabit.currentScore}/10
            </p>
          </div>
        )}
      </div>

      {improvement.actionToTry && (
        <div className="flex items-start gap-3 rounded-[8px] border border-accent-primary/30 bg-accent-primary/5 p-4">
          <Target className="mt-0.5 h-4 w-4 shrink-0 text-accent-primary" aria-hidden="true" />
          <div>
            <p className="text-xs font-medium text-accent-primary">One action to try next call</p>
            <p className="mt-1 text-sm text-text-primary">{improvement.actionToTry}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function ChangeList({
  title,
  items,
  icon: Icon,
  tone,
}: {
  title: string;
  items: PersonalImprovementType["deltas"];
  icon: React.ComponentType<{ className?: string }>;
  tone: "success" | "danger" | "neutral";
}) {
  const toneClass = tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-text-secondary";
  return (
    <div className="rounded-[8px] border border-border bg-surface p-4">
      <div className={`mb-2 flex items-center gap-1.5 text-xs font-medium ${toneClass}`}>
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {title}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-text-secondary">None</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {items.map((d) => (
            <li key={d.dimension} className="text-sm text-text-primary">
              {COACHING_DIMENSION_LABELS[d.dimension]}
              {d.delta !== null && d.delta !== 0 && (
                <span className={toneClass}> {d.delta > 0 ? "+" : ""}{d.delta}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
