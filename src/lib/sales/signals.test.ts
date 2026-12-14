import { describe, expect, it } from "vitest";
import { stageAgeDays } from "./signals";

describe("deal rescue: deterministic stage age", () => {
  const now = Date.parse("2026-12-15T00:00:00Z");
  it("flags open opportunities at 14 days exactly", () => {
    expect(stageAgeDays("qualified", "2026-12-01T00:00:00Z", now)).toBe(14);
    expect(stageAgeDays("negotiating", "2026-11-01T00:00:00Z", now)).toBe(44);
  });
  it("does not flag newer, unknown, invalid, or closed stages", () => {
    expect(stageAgeDays("qualified", "2026-12-02T00:00:00Z", now)).toBeNull();
    expect(stageAgeDays("engaged", null, now)).toBeNull();
    expect(stageAgeDays("proposal_sent", "invalid", now)).toBeNull();
    expect(stageAgeDays("won", "2026-10-01T00:00:00Z", now)).toBeNull();
    expect(stageAgeDays("raw", "2026-10-01T00:00:00Z", now)).toBeNull();
  });
});
