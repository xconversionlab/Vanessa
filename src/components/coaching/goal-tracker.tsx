"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, CheckCircle2, XCircle, Target } from "lucide-react";
import { createCoachingGoal, updateCoachingGoalStatus } from "@/actions/coaching";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";
import { COACHING_DIMENSIONS, COACHING_DIMENSION_LABELS } from "@/types/coaching";
import type { CoachingGoal } from "@/types/coaching";

/** Goal Tracking (Module 9) — set an improvement target (per-dimension
 * or overall), track it against real scores. Client Component: the
 * only interactive piece of the coaching UI beyond history filters. */
export function GoalTracker({ goals }: { goals: CoachingGoal[] }) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [dimension, setDimension] = useState("");
  const [targetScore, setTargetScore] = useState(8);
  const [targetDate, setTargetDate] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleCreate() {
    setError(null);
    startTransition(async () => {
      const result = await createCoachingGoal({
        dimension: dimension || null,
        target_score: targetScore,
        target_date: targetDate || null,
        note: note || null,
      });
      if (!result.success) {
        setError(result.error);
        return;
      }
      setShowForm(false);
      setDimension("");
      setNote("");
      router.refresh();
    });
  }

  function handleAbandon(goalId: string) {
    startTransition(async () => {
      await updateCoachingGoalStatus(goalId, "abandoned");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {goals.length === 0 && !showForm && (
        <p className="text-sm text-text-secondary">No active goals yet.</p>
      )}

      {goals.map((g) => (
        <div key={g.id} className="flex items-center justify-between rounded-[8px] border border-border bg-surface p-4">
          <div className="flex items-center gap-3">
            <Target className="h-4 w-4 text-accent-primary" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium text-text-primary">
                {g.dimension ? COACHING_DIMENSION_LABELS[g.dimension] : "Overall score"} → {g.target_score}/10
              </p>
              {g.target_date && (
                <p className="text-xs text-text-secondary">by {new Date(g.target_date).toLocaleDateString()}</p>
              )}
              {g.note && <p className="text-xs text-text-secondary">{g.note}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleAbandon(g.id)}
            disabled={isPending}
            title="Abandon this goal"
            className="rounded p-1 text-text-secondary hover:bg-danger/10 hover:text-danger"
          >
            <XCircle className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ))}

      {showForm ? (
        <div className="flex flex-col gap-3 rounded-[8px] border border-accent-primary/30 bg-surface p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="goal-dimension">Dimension (optional — leave blank for overall score)</Label>
              <select
                id="goal-dimension"
                value={dimension}
                onChange={(e) => setDimension(e.target.value)}
                className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
              >
                <option value="">Overall score</option>
                {COACHING_DIMENSIONS.map((d) => (
                  <option key={d} value={d}>
                    {COACHING_DIMENSION_LABELS[d]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="goal-target">Target score</Label>
              <input
                id="goal-target"
                type="number"
                min={1}
                max={10}
                value={targetScore}
                onChange={(e) => setTargetScore(Number(e.target.value))}
                className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="goal-date">Target date (optional)</Label>
              <input
                id="goal-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="goal-note">Note (optional)</Label>
              <input
                id="goal-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
              />
            </div>
          </div>
          <FormError message={error} />
          <div className="flex gap-2">
            <Button size="sm" onClick={handleCreate} isLoading={isPending}>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Save goal
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setShowForm(false)} disabled={isPending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => setShowForm(true)} className="self-start">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Set a goal
        </Button>
      )}
    </div>
  );
}
