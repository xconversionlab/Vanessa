import { z } from "zod";

/** Zod schema for the Sales Coach Agent's output (Master Spec Section
 * 6.2 Agent 6 / src/types/ai.ts's CoachingResult shape). All 9
 * dimensions are required — a response missing one is a validation
 * failure, not a silently-incomplete report (docs/AI-Agents.md). */
const COACHING_DIMENSIONS = [
  "energy", "confidence", "listening", "discovery", "rapport",
  "empathy", "questions", "closing", "professionalism",
] as const;

export const coachingScoreSchema = z.object({
  dimension: z.enum(COACHING_DIMENSIONS),
  score: z.number().int().min(1).max(10),
  explanation: z.string().min(1),
  suggestion: z.string().nullable(),
});

export const coachingResultSchema = z
  .object({
    scores: z.array(coachingScoreSchema).length(9, "Expected all 9 coaching dimensions"),
    overall_score: z.number().int().min(1).max(10),
    strengths: z.array(z.string()).default([]),
    improvements: z.array(z.string()).default([]),
    specific_coaching: z.string().min(1),
    best_moment: z.string().nullable(),
    missed_opportunity: z.string().nullable(),
    confidence: z.number().int().min(0).max(100).default(75),
  })
  .refine(
    (data) => {
      const dims = new Set(data.scores.map((s) => s.dimension));
      return COACHING_DIMENSIONS.every((d) => dims.has(d));
    },
    { message: "Coaching scores must cover all 9 dimensions exactly once" }
  );

export type CoachingResult = z.infer<typeof coachingResultSchema>;
export { COACHING_DIMENSIONS };
