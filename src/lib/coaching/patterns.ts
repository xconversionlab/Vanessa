import type { CoachingScore, CoachingDimension, CoachingPattern } from "@/types/coaching";
import { COACHING_DIMENSION_LABELS } from "@/types/coaching";

/**
 * Deterministic pattern detection (Module 9, DL-019). Statistical
 * threshold/frequency analysis over accumulated coaching_scores
 * history — never an AI call (see DL-019's Coaching Architecture
 * Review for why). "Never invent patterns, only report patterns
 * supported by accumulated evidence" is enforced structurally here:
 * every CoachingPattern this module returns carries the exact
 * evidenceCount/sampleSize that produced it, and a pattern is never
 * returned below MIN_SAMPLE_SIZE calls of history — not enough
 * evidence to claim a pattern, so none is claimed.
 */

const MIN_SAMPLE_SIZE = 3; // fewer calls than this = not enough evidence for any pattern claim
const WEAKNESS_THRESHOLD = 6; // score at/below this counts toward a weakness pattern
const STRENGTH_THRESHOLD = 8; // score at/above this counts toward a strength pattern
const PATTERN_FREQUENCY_THRESHOLD = 0.6; // must show up in >=60% of recent calls to count as a pattern, not a one-off

export function detectPatterns(
  scoresByInteraction: { interactionId: string; occurredAt: string; scores: CoachingScore[] }[]
): CoachingPattern[] {
  const sorted = [...scoresByInteraction].sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
  );
  const recentWindow = sorted.slice(0, Math.max(MIN_SAMPLE_SIZE, 10)); // evidence window: last 10 calls, or all if fewer

  if (recentWindow.length < MIN_SAMPLE_SIZE) {
    return []; // not enough evidence — never invent a pattern from too little data
  }

  const dimensionOccurrences = new Map<CoachingDimension, { weak: number; strong: number; total: number }>();

  for (const call of recentWindow) {
    for (const s of call.scores) {
      const entry = dimensionOccurrences.get(s.dimension) ?? { weak: 0, strong: 0, total: 0 };
      entry.total += 1;
      if (s.score <= WEAKNESS_THRESHOLD) entry.weak += 1;
      if (s.score >= STRENGTH_THRESHOLD) entry.strong += 1;
      dimensionOccurrences.set(s.dimension, entry);
    }
  }

  const patterns: CoachingPattern[] = [];

  for (const [dimension, { weak, strong, total }] of dimensionOccurrences) {
    if (total < MIN_SAMPLE_SIZE) continue;

    const weakFrequency = weak / total;
    const strongFrequency = strong / total;
    const label = COACHING_DIMENSION_LABELS[dimension];

    if (weakFrequency >= PATTERN_FREQUENCY_THRESHOLD) {
      patterns.push({
        id: `weakness-${dimension}`,
        label: `Recurring weakness: ${label}`,
        kind: "weakness",
        dimension,
        evidenceCount: weak,
        sampleSize: total,
        description: `${label} scored ${WEAKNESS_THRESHOLD}/10 or below in ${weak} of your last ${total} calls.`,
      });
    }

    if (strongFrequency >= PATTERN_FREQUENCY_THRESHOLD) {
      patterns.push({
        id: `strength-${dimension}`,
        label: `Recurring strength: ${label}`,
        kind: "strength",
        dimension,
        evidenceCount: strong,
        sampleSize: total,
        description: `${label} scored ${STRENGTH_THRESHOLD}/10 or above in ${strong} of your last ${total} calls.`,
      });
    }
  }

  return patterns.sort((a, b) => b.evidenceCount / b.sampleSize - a.evidenceCount / a.sampleSize);
}
