import "server-only";

/**
 * Relationship Intelligence (Agent 5, docs/AI-Agents.md). NOT an LLM
 * call — a pure, deterministic function so the score is auditable
 * (same inputs always produce the same output, unlike an LLM call).
 * Recomputed after every successful Call Processing run (Universal
 * Processing Contract Stage 3b, docs/Architecture.md Section 5).
 */

export interface RelationshipScoringInput {
  /** Days since the most recent interaction. Null if this is the first. */
  daysSinceLastContact: number | null;
  /** Total interaction count with this company/contact. */
  totalInteractions: number;
  /** Interactions in the last 30 days. */
  recentInteractionCount: number;
  /** Average interest_level (0-100) across recorded interactions. */
  avgInterestLevel: number | null;
  /** Fraction of "promises_made" that were later fulfilled (0-1). Null if none tracked. */
  promiseKeepRate: number | null;
  /** Fraction of interactions with outcome in {connected, interested, meeting_scheduled}. */
  positiveOutcomeRate: number;
}

/**
 * Weighted scoring, 0-100. Weights sum to 100; each component is
 * independently 0-100 before weighting, so the formula stays legible
 * and each term's contribution is easy to reason about in isolation.
 */
export function calculateRelationshipScore(input: RelationshipScoringInput): number {
  const recencyScore = scoreRecency(input.daysSinceLastContact);
  const frequencyScore = scoreFrequency(input.recentInteractionCount);
  const sentimentScore = input.avgInterestLevel ?? 50;
  const promiseScore = input.promiseKeepRate !== null ? input.promiseKeepRate * 100 : 70;
  const outcomeScore = input.positiveOutcomeRate * 100;

  const weighted =
    recencyScore * 0.25 +
    frequencyScore * 0.15 +
    sentimentScore * 0.25 +
    promiseScore * 0.15 +
    outcomeScore * 0.2;

  return Math.max(0, Math.min(100, Math.round(weighted)));
}

function scoreRecency(daysSinceLastContact: number | null): number {
  if (daysSinceLastContact === null) return 50; // no history yet — neutral
  if (daysSinceLastContact <= 3) return 100;
  if (daysSinceLastContact <= 7) return 85;
  if (daysSinceLastContact <= 14) return 65;
  if (daysSinceLastContact <= 30) return 40;
  if (daysSinceLastContact <= 60) return 20;
  return 5;
}

function scoreFrequency(recentInteractionCount: number): number {
  if (recentInteractionCount >= 5) return 100;
  if (recentInteractionCount >= 3) return 80;
  if (recentInteractionCount >= 1) return 55;
  return 20;
}
