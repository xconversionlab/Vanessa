import { describe, it, expect } from "vitest";
import {
  findLongestInactiveRelationships,
  findMostEngagedCompanies,
  findMostCommonObjections,
  findFastestRespondingCompanies,
} from "./insights";

/**
 * Final-review tests (Phase 9): Relationship Memory's deterministic
 * insight layer. These outputs are presented to the user as facts
 * about their own history ("X days since contact", "raised in N
 * calls") — a sorting or counting error here is a factual error in
 * the product, so the aggregation rules are load-bearing.
 */

describe("findLongestInactiveRelationships", () => {
  const now = new Date("2026-07-21T00:00:00Z");

  it("computes whole days since last contact and sorts most-stale first", () => {
    const result = findLongestInactiveRelationships(
      [
        { companyId: "a", companyName: "A", interactionDates: [], lastInteractionAt: "2026-07-11T00:00:00Z" }, // 10 days
        { companyId: "b", companyName: "B", interactionDates: [], lastInteractionAt: "2026-04-22T00:00:00Z" }, // 90 days
      ],
      now
    );
    expect(result.map((r) => r.companyId)).toEqual(["b", "a"]);
    expect(result[0]!.daysSinceLastContact).toBe(90);
    expect(result[1]!.daysSinceLastContact).toBe(10);
  });

  it("excludes companies with no interaction history rather than fabricating a staleness number", () => {
    const result = findLongestInactiveRelationships(
      [{ companyId: "new", companyName: "Never contacted", interactionDates: [], lastInteractionAt: null }],
      now
    );
    expect(result).toEqual([]);
  });
});

describe("findMostEngagedCompanies", () => {
  it("ranks by interaction count, descending", () => {
    const result = findMostEngagedCompanies([
      { companyId: "a", companyName: "A", interactionDates: ["1"], lastInteractionAt: "1" },
      { companyId: "b", companyName: "B", interactionDates: ["1", "2", "3"], lastInteractionAt: "3" },
    ]);
    expect(result.map((r) => r.companyId)).toEqual(["b", "a"]);
    expect(result[0]!.interactionCount).toBe(3);
  });
});

describe("findMostCommonObjections", () => {
  it("dedupes within a single call — one conversation repeating an objection is one instance", () => {
    const result = findMostCommonObjections([
      ["too expensive", "Too Expensive"], // same objection twice in one call → 1
      ["too expensive"],
    ]);
    expect(result).toEqual([{ text: "too expensive", count: 2 }]);
  });

  it("requires at least 2 occurrences — a single mention is not a 'common' objection", () => {
    const result = findMostCommonObjections([["one-off concern"], ["different concern"]]);
    expect(result).toEqual([]);
  });

  it("normalizes case/whitespace so the same objection phrased identically groups together", () => {
    const result = findMostCommonObjections([[" Budget Frozen "], ["budget frozen"]]);
    expect(result).toEqual([{ text: "budget frozen", count: 2 }]);
  });
});

describe("findFastestRespondingCompanies", () => {
  it("averages response-day samples to one decimal and sorts fastest first", () => {
    const result = findFastestRespondingCompanies([
      { companyId: "slow", companyName: "Slow", responseDaysSamples: [4, 5] }, // 4.5
      { companyId: "fast", companyName: "Fast", responseDaysSamples: [1, 2] }, // 1.5
    ]);
    expect(result.map((r) => r.companyId)).toEqual(["fast", "slow"]);
    expect(result[0]!.avgResponseDays).toBe(1.5);
    expect(result[1]!.avgResponseDays).toBe(4.5);
  });

  it("excludes companies with no response samples rather than reporting a fake average", () => {
    expect(
      findFastestRespondingCompanies([{ companyId: "x", companyName: "X", responseDaysSamples: [] }])
    ).toEqual([]);
  });
});
