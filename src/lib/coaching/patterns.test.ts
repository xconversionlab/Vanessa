import { describe, it, expect } from "vitest";
import { detectPatterns } from "./patterns";
import type { CoachingScore } from "@/types/coaching";

/**
 * Final-review tests (Phase 9): coaching pattern detection. The
 * module's contract is "never invent patterns, only report patterns
 * supported by accumulated evidence" (DL-019) — so the evidence
 * thresholds (MIN_SAMPLE_SIZE=3, frequency>=60%) are the product
 * promise itself, not implementation details.
 */

function call(interactionId: string, occurredAt: string, dimension: string, score: number) {
  return {
    interactionId,
    occurredAt,
    scores: [{ dimension, score, evidence: "e" } as unknown as CoachingScore],
  };
}

describe("detectPatterns", () => {
  it("returns nothing below the minimum sample size — two calls is not enough evidence for any claim", () => {
    const result = detectPatterns([
      call("1", "2026-07-01", "listening", 3),
      call("2", "2026-07-02", "listening", 3),
    ]);
    expect(result).toEqual([]);
  });

  it("reports a recurring weakness when a dimension scores <=6 in at least 60% of calls", () => {
    const result = detectPatterns([
      call("1", "2026-07-01", "listening", 4),
      call("2", "2026-07-02", "listening", 5),
      call("3", "2026-07-03", "listening", 9), // 2/3 weak = 66% >= 60%
    ]);
    const weakness = result.find((p) => p.kind === "weakness");
    expect(weakness).toBeDefined();
    expect(weakness!.evidenceCount).toBe(2);
    expect(weakness!.sampleSize).toBe(3);
    expect(weakness!.description).toContain("2 of your last 3 calls");
  });

  it("does NOT report a weakness below the 60% frequency threshold — a one-off bad call is not a pattern", () => {
    const result = detectPatterns([
      call("1", "2026-07-01", "listening", 4), // 1/3 weak = 33% < 60%
      call("2", "2026-07-02", "listening", 9),
      call("3", "2026-07-03", "listening", 9),
    ]);
    expect(result.filter((p) => p.kind === "weakness")).toEqual([]);
  });

  it("reports a recurring strength for scores >=8 at the same frequency bar", () => {
    const result = detectPatterns([
      call("1", "2026-07-01", "energy", 9),
      call("2", "2026-07-02", "energy", 8),
      call("3", "2026-07-03", "energy", 10),
    ]);
    const strength = result.find((p) => p.kind === "strength");
    expect(strength).toBeDefined();
    expect(strength!.evidenceCount).toBe(3);
  });

  it("only considers the most recent 10 calls — old history cannot outvote current behavior", () => {
    // 10 recent strong calls, then 15 older weak ones. If the window
    // leaked, weakness would dominate; the contract says it must not.
    const recent = Array.from({ length: 10 }, (_, i) =>
      call(`r${i}`, `2026-07-${String(i + 10).padStart(2, "0")}`, "confidence", 9)
    );
    const old = Array.from({ length: 15 }, (_, i) =>
      call(`o${i}`, `2026-01-${String(i + 1).padStart(2, "0")}`, "confidence", 2)
    );
    const result = detectPatterns([...old, ...recent]);
    expect(result.find((p) => p.kind === "weakness")).toBeUndefined();
    expect(result.find((p) => p.kind === "strength")).toBeDefined();
  });

  it("every reported pattern carries its exact evidence counts — no unexplained claims", () => {
    const result = detectPatterns([
      call("1", "2026-07-01", "discovery", 3),
      call("2", "2026-07-02", "discovery", 3),
      call("3", "2026-07-03", "discovery", 3),
    ]);
    for (const p of result) {
      expect(p.evidenceCount).toBeGreaterThan(0);
      expect(p.sampleSize).toBeGreaterThanOrEqual(p.evidenceCount);
      expect(p.description).toContain(String(p.evidenceCount));
    }
  });
});
