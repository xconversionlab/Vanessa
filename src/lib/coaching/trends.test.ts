import { describe, it, expect } from "vitest";
import { computeTrendDirection } from "./trends";

/** Final-review tests (Phase 9). Trend direction drives the coaching
 * dashboard's headline claim ("you're improving") — a wrong sign here
 * misleads the user about their own progress. */

const point = (overallScore: number) => ({
  interactionId: "00000000-0000-0000-0000-000000000000",
  date: "2026-07-01",
  occurredAt: "2026-07-01T00:00:00Z",
  overallScore,
  dimensionScores: {},
});

describe("computeTrendDirection", () => {
  it("requires at least 2 points", () => {
    expect(computeTrendDirection([])).toBe("insufficient_data");
    expect(computeTrendDirection([point(5)])).toBe("insufficient_data");
  });

  it("detects improvement when recent scores rise beyond the threshold", () => {
    expect(computeTrendDirection([point(4), point(4), point(4), point(6), point(7), point(7)])).toBe("improving");
  });

  it("detects decline when recent scores fall beyond the threshold", () => {
    expect(computeTrendDirection([point(8), point(8), point(8), point(5), point(5), point(5)])).toBe("declining");
  });

  it("small fluctuations stay stable — no false 'improving' claims from noise", () => {
    expect(computeTrendDirection([point(7), point(7.2), point(7.1), point(7.3)])).toBe("stable");
  });
});
