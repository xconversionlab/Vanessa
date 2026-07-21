import type { Database } from "@/types/database";

export type CoachingScore = Database["public"]["Tables"]["coaching_scores"]["Row"];
export type CoachingSummary = Database["public"]["Tables"]["coaching_summaries"]["Row"];
export type CoachingGoal = Database["public"]["Tables"]["coaching_goals"]["Row"];
export type CoachingGoalUpdate = Database["public"]["Tables"]["coaching_goals"]["Update"];
export type CoachingDimension = Database["public"]["Enums"]["coaching_dimension"];

/**
 * The REAL 9 tracked dimensions (DL-019) — not the 12 the Module 9
 * instruction listed. Labels are display-only; the underlying enum
 * values (matching the database and the coaching@1.0.0 prompt exactly)
 * are the source of truth.
 */
export const COACHING_DIMENSIONS: CoachingDimension[] = [
  "energy", "confidence", "listening", "discovery", "rapport",
  "empathy", "questions", "closing", "professionalism",
];

export const COACHING_DIMENSION_LABELS: Record<CoachingDimension, string> = {
  energy: "Energy",
  confidence: "Confidence",
  listening: "Listening",
  discovery: "Discovery",
  rapport: "Rapport",
  empathy: "Empathy",
  questions: "Question Quality",
  closing: "Closing",
  professionalism: "Professionalism",
};

export interface CoachingReport {
  interactionId: string;
  companyId: string | null;
  companyName: string | null;
  contactId: string | null;
  contactName: string | null;
  occurredAt: string;
  outcome: string | null;
  summary: CoachingSummary;
  scores: CoachingScore[];
}

/** One dimension's change between two consecutive calls — the basis
 * for "what improved / what regressed / what stayed consistent." */
export interface DimensionDelta {
  dimension: CoachingDimension;
  currentScore: number;
  previousScore: number | null;
  delta: number | null;
  direction: "improved" | "regressed" | "consistent" | "first_call";
}

/** Personal Improvement analysis for one call relative to the previous
 * one (Module 9's "Personal Improvement" section) — entirely derived
 * from already-scored data, no new AI call. */
export interface PersonalImprovement {
  deltas: DimensionDelta[];
  improved: DimensionDelta[];
  regressed: DimensionDelta[];
  consistent: DimensionDelta[];
  bestHabit: DimensionDelta | null;
  worstHabit: DimensionDelta | null;
  highestImpactImprovement: DimensionDelta | null;
  nextObjective: DimensionDelta | null;
  actionToTry: string | null;
}

/** A coaching pattern detected across accumulated call history —
 * always evidence-backed (DL-019: deterministic, not AI-generated). */
export interface CoachingPattern {
  id: string;
  label: string;
  kind: "strength" | "weakness";
  dimension: CoachingDimension | null;
  evidenceCount: number;
  sampleSize: number;
  description: string;
}

export interface TrendPoint {
  interactionId: string;
  occurredAt: string;
  overallScore: number;
  dimensionScores: Partial<Record<CoachingDimension, number>>;
}

export interface PeriodProgress {
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  callCount: number;
  avgOverallScore: number | null;
  previousAvgOverallScore: number | null;
  dimensionAverages: Partial<Record<CoachingDimension, number>>;
}

export interface CoachingDashboardStats {
  totalCallsCoached: number;
  avgOverallScore: number | null;
  latestOverallScore: number | null;
  trendDirection: "improving" | "declining" | "stable" | "insufficient_data";
  strengths: CoachingPattern[];
  weaknesses: CoachingPattern[];
  activeGoals: CoachingGoal[];
  recentReports: CoachingReport[];
}

export interface CoachingSearchFilters {
  search?: string;
  companyId?: string;
  contactId?: string;
  dateFrom?: string;
  dateTo?: string;
  minScore?: number;
  maxScore?: number;
  dimension?: CoachingDimension;
  outcome?: string;
}
