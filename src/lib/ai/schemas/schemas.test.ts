import { describe, it, expect } from "vitest";
import { dailyBriefResultSchema } from "./daily-brief";
import { coachingResultSchema } from "./coaching";

/**
 * Final-review tests (Phase 9): AI output validation. These schemas
 * are the ONLY barrier between raw model output and the database —
 * executeAgent() persists nothing that fails them. A schema that
 * silently accepts malformed output would let hallucinated shapes
 * into daily_briefs/coaching_scores, so rejection behavior is as
 * load-bearing as acceptance behavior.
 */

describe("dailyBriefResultSchema", () => {
  const minimalValid = {
    stats: {
      total_companies: 5, total_contacts: 10, calls_this_week: 3,
      emails_this_week: 2, pending_follow_ups: 4, overdue_items: 1,
    },
    full_brief: "A short brief.",
  };

  it("applies [] defaults for omitted arrays — the model may legitimately return nothing for a section", () => {
    const parsed = dailyBriefResultSchema.parse(minimalValid);
    expect(parsed.priorities).toEqual([]);
    expect(parsed.recommendations).toEqual([]);
  });

  it("rejects negative stats — a hallucinated count must not persist", () => {
    expect(() =>
      dailyBriefResultSchema.parse({ ...minimalValid, stats: { ...minimalValid.stats, total_companies: -1 } })
    ).toThrow();
  });

  it("rejects a missing full_brief — the narrative is the product", () => {
    const { full_brief: _omitted, ...withoutBrief } = minimalValid;
    expect(() => dailyBriefResultSchema.parse(withoutBrief)).toThrow();
  });

  it("rejects priorities missing required fields — partial objects must not reach the dashboard", () => {
    expect(() =>
      dailyBriefResultSchema.parse({
        ...minimalValid,
        priorities: [{ company_id: "abc", company_name: "Acme" }], // missing reason + suggested_action
      })
    ).toThrow();
  });
});

describe("coachingResultSchema", () => {
  it("rejects fewer than the required 9 coaching dimensions — a partial scorecard is not a scorecard", () => {
    const scores = Array.from({ length: 8 }, (_, i) => ({
      dimension: "energy",
      score: 7,
      evidence: `evidence ${i}`,
    }));
    expect(() => coachingResultSchema.parse({ scores })).toThrow();
  });
});
