import type {
  CoachingScore,
  CoachingSummary,
  CoachingDimension,
  DimensionDelta,
  PersonalImprovement,
  TrendPoint,
  PeriodProgress,
} from "@/types/coaching";
import { COACHING_DIMENSIONS, COACHING_DIMENSION_LABELS } from "@/types/coaching";

/**
 * Deterministic trend/progress analysis (Module 9, DL-019) — pure
 * functions over already-AI-scored data. No AI call, no I/O; every
 * function here is unit-testable with plain objects.
 */

const IMPROVEMENT_THRESHOLD = 1; // score delta below this counts as "consistent," not improved/regressed

export function computePersonalImprovement(
  currentScores: CoachingScore[],
  previousScores: CoachingScore[] | null
): PersonalImprovement {
  const prevByDimension = new Map(
    (previousScores ?? []).map((s) => [s.dimension, s.score])
  );

  const deltas: DimensionDelta[] = currentScores.map((s) => {
    const previousScore = prevByDimension.get(s.dimension) ?? null;
    if (previousScore === null) {
      return {
        dimension: s.dimension,
        currentScore: s.score,
        previousScore: null,
        delta: null,
        direction: "first_call" as const,
      };
    }
    const delta = s.score - previousScore;
    const direction =
      delta > IMPROVEMENT_THRESHOLD - 1 && delta > 0
        ? "improved"
        : delta < 0 && Math.abs(delta) >= IMPROVEMENT_THRESHOLD
          ? "regressed"
          : "consistent";
    return { dimension: s.dimension, currentScore: s.score, previousScore, delta, direction };
  });

  const improved = deltas.filter((d) => d.direction === "improved").sort((a, b) => (b.delta ?? 0) - (a.delta ?? 0));
  const regressed = deltas.filter((d) => d.direction === "regressed").sort((a, b) => (a.delta ?? 0) - (b.delta ?? 0));
  const consistent = deltas.filter((d) => d.direction === "consistent" || d.direction === "first_call");

  const bestHabit = [...deltas].sort((a, b) => b.currentScore - a.currentScore)[0] ?? null;
  const worstHabit = [...deltas].sort((a, b) => a.currentScore - b.currentScore)[0] ?? null;
  const highestImpactImprovement = improved[0] ?? null;
  // Next objective: the lowest-scoring dimension that isn't already
  // the best habit — the most useful place to focus next, grounded in
  // the actual weakest measured area, not a guess.
  const nextObjective =
    [...deltas].sort((a, b) => a.currentScore - b.currentScore).find((d) => d.dimension !== bestHabit?.dimension) ??
    null;

  const actionToTry = nextObjective
    ? `Focus on ${COACHING_DIMENSION_LABELS[nextObjective.dimension]} on the next call — it's currently your lowest-scoring area (${nextObjective.currentScore}/10).`
    : null;

  return { deltas, improved, regressed, consistent, bestHabit, worstHabit, highestImpactImprovement, nextObjective, actionToTry };
}

export function buildTrendPoints(
  reports: { interactionId: string; occurredAt: string; summary: CoachingSummary; scores: CoachingScore[] }[]
): TrendPoint[] {
  return reports
    .map((r) => ({
      interactionId: r.interactionId,
      occurredAt: r.occurredAt,
      overallScore: r.summary.overall_score,
      dimensionScores: Object.fromEntries(
        r.scores.map((s) => [s.dimension, s.score])
      ) as Partial<Record<CoachingDimension, number>>,
    }))
    .sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime());
}

export function computeTrendDirection(points: TrendPoint[]): "improving" | "declining" | "stable" | "insufficient_data" {
  if (points.length < 2) return "insufficient_data";
  const recent = points.slice(-3);
  const earlier = points.slice(0, Math.max(1, points.length - 3));
  const recentAvg = recent.reduce((sum, p) => sum + p.overallScore, 0) / recent.length;
  const earlierAvg = earlier.reduce((sum, p) => sum + p.overallScore, 0) / earlier.length;
  const diff = recentAvg - earlierAvg;
  if (diff > 0.4) return "improving";
  if (diff < -0.4) return "declining";
  return "stable";
}

/** Groups trend points into calendar-week or calendar-month buckets and
 * averages each — the basis for Weekly/Monthly Progress. */
export function computePeriodProgress(
  points: TrendPoint[],
  granularity: "week" | "month"
): PeriodProgress[] {
  const buckets = new Map<string, TrendPoint[]>();

  for (const p of points) {
    const date = new Date(p.occurredAt);
    const key =
      granularity === "week"
        ? isoWeekKey(date)
        : `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(p);
  }

  const sortedKeys = Array.from(buckets.keys()).sort();
  const results: PeriodProgress[] = [];

  for (let i = 0; i < sortedKeys.length; i++) {
    const key = sortedKeys[i]!;
    const bucketPoints = buckets.get(key)!;
    const prevBucketPoints = i > 0 ? buckets.get(sortedKeys[i - 1]!) : null;

    const dimensionSums = new Map<CoachingDimension, { sum: number; count: number }>();
    for (const p of bucketPoints) {
      for (const dim of COACHING_DIMENSIONS) {
        const score = p.dimensionScores[dim];
        if (score === undefined) continue;
        const entry = dimensionSums.get(dim) ?? { sum: 0, count: 0 };
        entry.sum += score;
        entry.count += 1;
        dimensionSums.set(dim, entry);
      }
    }
    const dimensionAverages: Partial<Record<CoachingDimension, number>> = {};
    for (const [dim, { sum, count }] of dimensionSums) {
      dimensionAverages[dim] = Math.round((sum / count) * 10) / 10;
    }

    results.push({
      periodLabel: key,
      periodStart: bucketPoints[0]!.occurredAt,
      periodEnd: bucketPoints[bucketPoints.length - 1]!.occurredAt,
      callCount: bucketPoints.length,
      avgOverallScore:
        bucketPoints.length > 0
          ? Math.round((bucketPoints.reduce((s, p) => s + p.overallScore, 0) / bucketPoints.length) * 10) / 10
          : null,
      previousAvgOverallScore:
        prevBucketPoints && prevBucketPoints.length > 0
          ? Math.round((prevBucketPoints.reduce((s, p) => s + p.overallScore, 0) / prevBucketPoints.length) * 10) / 10
          : null,
      dimensionAverages,
    });
  }

  return results;
}

function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNum).padStart(2, "0")}`;
}
