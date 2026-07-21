/**
 * Deterministic Lead Score / Urgency / Priority (Module 11, DL-024).
 * Pure functions, no I/O, no AI call — combines already-scored AI
 * signals (opportunity_score, relationship_score) with accumulated
 * evidence (days since contact, outstanding items) into new derived
 * metrics. Every score returns its own explanation — "never display
 * unexplained numbers" enforced structurally, not just by convention.
 */

export interface ScoreInputs {
  opportunityScore: number | null; // AI-owned, companies.ai_opportunity_score
  relationshipScore: number | null; // AI-owned, companies.ai_relationship_score
  daysSinceLastInteraction: number | null;
  outstandingPromiseCount: number;
  outstandingFollowUpCount: number;
  recentHiringSignalCount: number; // buying signals mentioning hiring/growth in the last 90 days
}

export interface ScoredMetric {
  score: number; // 0-100
  label: "low" | "medium" | "high";
  explanation: string;
}

/** Shared hiring-signal detection — used by both
 * getLeadIntelligenceDashboard and the lead detail page, so this
 * pattern-match logic exists in exactly one place, not two. */
export function countHiringSignals(interactions: { ai_buying_signals: unknown }[]): number {
  return interactions.reduce((count, i) => {
    const signals = (i.ai_buying_signals as string[]) ?? [];
    const hasHiringSignal = signals.some((s) => /hir(e|ing)|growth|expand|fleet/i.test(s));
    return hasHiringSignal ? count + 1 : count;
  }, 0);
}

const LABEL_THRESHOLDS = { high: 70, medium: 40 };
function labelFor(score: number): ScoredMetric["label"] {
  if (score >= LABEL_THRESHOLDS.high) return "high";
  if (score >= LABEL_THRESHOLDS.medium) return "medium";
  return "low";
}

/**
 * Lead Score: how good a fit this company is overall, blending the
 * AI's opportunity judgment with the accumulated relationship signal —
 * a company can be a great "fit" (high opportunity_score) but the
 * relationship might not be warm enough yet, or vice versa. 60/40
 * weighting favors opportunity fit slightly, since that's closer to
 * "should we be pursuing this lead at all."
 */
export function computeLeadScore(inputs: ScoreInputs): ScoredMetric {
  const opportunity = inputs.opportunityScore ?? 50; // neutral default when not yet researched
  const relationship = inputs.relationshipScore ?? 50;
  const score = Math.round(opportunity * 0.6 + relationship * 0.4);

  const parts: string[] = [];
  parts.push(inputs.opportunityScore !== null ? `opportunity fit ${opportunity}/100` : "opportunity fit not yet researched (defaulted 50)");
  parts.push(inputs.relationshipScore !== null ? `relationship strength ${relationship}/100` : "no relationship history yet (defaulted 50)");

  return {
    score,
    label: labelFor(score),
    explanation: `Weighted from ${parts.join(" and ")} (60% opportunity, 40% relationship).`,
  };
}

/**
 * Urgency: how time-sensitive acting on this lead is right now —
 * driven by staleness (going cold) and outstanding commitments
 * (things already promised that are aging), not by how "good" the lead
 * is (that's Lead Score's job).
 */
export function computeUrgency(inputs: ScoreInputs): ScoredMetric {
  let score = 0;
  const parts: string[] = [];

  if (inputs.daysSinceLastInteraction !== null) {
    const stalenessScore = Math.min(40, Math.round(inputs.daysSinceLastInteraction / 2));
    score += stalenessScore;
    parts.push(`${inputs.daysSinceLastInteraction} days since last contact (+${stalenessScore})`);
  }

  const promiseScore = Math.min(30, inputs.outstandingPromiseCount * 10);
  if (promiseScore > 0) {
    score += promiseScore;
    parts.push(`${inputs.outstandingPromiseCount} outstanding promise(s) (+${promiseScore})`);
  }

  const followUpScore = Math.min(30, inputs.outstandingFollowUpCount * 10);
  if (followUpScore > 0) {
    score += followUpScore;
    parts.push(`${inputs.outstandingFollowUpCount} outstanding follow-up(s) (+${followUpScore})`);
  }

  score = Math.min(100, score);

  return {
    score,
    label: labelFor(score),
    explanation: parts.length > 0 ? parts.join("; ") + "." : "No staleness or outstanding commitments detected.",
  };
}

/**
 * Priority: the actionable "work this one next" signal — combines Lead
 * Score (is it worth pursuing) with Urgency (does it need attention
 * now) and a boost for fresh hiring signals (a real-world trigger event
 * worth acting on quickly).
 */
export function computePriority(leadScore: ScoredMetric, urgency: ScoredMetric, inputs: ScoreInputs): ScoredMetric {
  const signalBoost = Math.min(20, inputs.recentHiringSignalCount * 10);
  const score = Math.min(100, Math.round(leadScore.score * 0.5 + urgency.score * 0.3 + signalBoost));

  const parts = [
    `lead score ${leadScore.score} (50%)`,
    `urgency ${urgency.score} (30%)`,
  ];
  if (signalBoost > 0) {
    parts.push(`${inputs.recentHiringSignalCount} recent hiring signal(s) (+${signalBoost})`);
  }

  return {
    score,
    label: labelFor(score),
    explanation: `Combined from ${parts.join(", ")}.`,
  };
}
