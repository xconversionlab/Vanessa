import { describe, it, expect } from "vitest";
import { computeLeadScore, computeUrgency, computePriority, countHiringSignals, type ScoreInputs } from "./scoring";

/**
 * Final-review test suite (Phase 9). These are the deterministic
 * scoring functions the Leads dashboard, lead detail page, and Daily
 * Brief all depend on — and the same functions whose inputs were
 * silently zeroed by the count-destructuring bug fixed in the final
 * phase (DL-029). Behavior-based, not implementation-mirroring: each
 * asserts a property a salesperson depends on.
 */

const baseInputs: ScoreInputs = {
  opportunityScore: null,
  relationshipScore: null,
  daysSinceLastInteraction: null,
  outstandingPromiseCount: 0,
  outstandingFollowUpCount: 0,
  recentHiringSignalCount: 0,
};

describe("computeLeadScore", () => {
  it("weights opportunity 60/40 over relationship", () => {
    const result = computeLeadScore({ ...baseInputs, opportunityScore: 100, relationshipScore: 0 });
    expect(result.score).toBe(60);
    const inverse = computeLeadScore({ ...baseInputs, opportunityScore: 0, relationshipScore: 100 });
    expect(inverse.score).toBe(40);
  });

  it("defaults unresearched companies to a neutral 50, and says so in the explanation", () => {
    const result = computeLeadScore(baseInputs);
    expect(result.score).toBe(50);
    expect(result.explanation).toContain("not yet researched");
  });

  it("labels follow the documented thresholds (>=70 high, >=40 medium)", () => {
    expect(computeLeadScore({ ...baseInputs, opportunityScore: 80, relationshipScore: 80 }).label).toBe("high");
    expect(computeLeadScore({ ...baseInputs, opportunityScore: 50, relationshipScore: 50 }).label).toBe("medium");
    expect(computeLeadScore({ ...baseInputs, opportunityScore: 10, relationshipScore: 10 }).label).toBe("low");
  });
});

describe("computeUrgency", () => {
  it("outstanding promises raise urgency — the exact input the count bug silently zeroed", () => {
    const without = computeUrgency({ ...baseInputs, daysSinceLastInteraction: 10 });
    const withPromises = computeUrgency({ ...baseInputs, daysSinceLastInteraction: 10, outstandingPromiseCount: 3 });
    expect(withPromises.score).toBeGreaterThan(without.score);
  });

  it("outstanding follow-ups raise urgency", () => {
    const without = computeUrgency({ ...baseInputs, daysSinceLastInteraction: 10 });
    const withFollowUps = computeUrgency({ ...baseInputs, daysSinceLastInteraction: 10, outstandingFollowUpCount: 2 });
    expect(withFollowUps.score).toBeGreaterThan(without.score);
  });

  it("scores stay within 0-100 even at extreme inputs", () => {
    const extreme = computeUrgency({
      ...baseInputs,
      daysSinceLastInteraction: 500,
      outstandingPromiseCount: 50,
      outstandingFollowUpCount: 50,
      recentHiringSignalCount: 50,
    });
    expect(extreme.score).toBeGreaterThanOrEqual(0);
    expect(extreme.score).toBeLessThanOrEqual(100);
  });
});

describe("computePriority", () => {
  it("combines lead score and urgency: a high/high lead outranks a high/low one", () => {
    const hot: ScoreInputs = { ...baseInputs, opportunityScore: 90, relationshipScore: 80, daysSinceLastInteraction: 60, outstandingPromiseCount: 2 };
    const cold: ScoreInputs = { ...baseInputs, opportunityScore: 90, relationshipScore: 80, daysSinceLastInteraction: 1 };
    const hotPriority = computePriority(computeLeadScore(hot), computeUrgency(hot), hot);
    const coldPriority = computePriority(computeLeadScore(cold), computeUrgency(cold), cold);
    expect(hotPriority.score).toBeGreaterThan(coldPriority.score);
  });
});

describe("countHiringSignals", () => {
  it("counts interactions containing hiring-related signals, one per interaction", () => {
    expect(
      countHiringSignals([
        { ai_buying_signals: ["hiring drivers", "needs staff"] }, // 2 signals, 1 interaction → 1
        { ai_buying_signals: ["expanding fleet"] },
        { ai_buying_signals: ["price sensitive"] }, // not a hiring signal
      ])
    ).toBe(2);
  });

  it("tolerates null/malformed ai_buying_signals without throwing — AI columns are not guaranteed clean", () => {
    expect(countHiringSignals([{ ai_buying_signals: null }, { ai_buying_signals: undefined }])).toBe(0);
  });
});
