import { z } from "zod";

/**
 * Zod schema for the Pre-Call Brief Agent's output (prompt-registry.ts
 * id: "pre-call-brief", already registered by Module 6). Matches
 * `vanessa-master-spec.md` Section 5's `PreCallBriefResult` interface,
 * extended with the additional sections this delivery's instruction
 * explicitly asks for (talking points, follow-up objective, next best
 * action, AI confidence) — the original interface's fields are kept
 * as-is, not renamed, to stay faithful to what Module 6 already
 * specified; new fields are additive.
 */
export const preCallBriefResultSchema = z.object({
  company_name: z.string(),
  contact_name: z.string().nullable(),
  timeline_summary: z.string(),
  hiring_status: z.string(),
  fleet_info: z.string(),
  pain_points: z.array(z.string()).default([]),
  what_changed: z.array(z.string()).default([]),
  suggested_opener: z.string(),
  questions_to_ask: z.array(z.string()).default([]),
  things_not_to_mention: z.array(z.string()).default([]),

  // Additive (this delivery's instruction, beyond the original interface):
  recommended_talking_points: z.array(z.string()).default([]),
  recommended_follow_up_objective: z.string().nullable(),
  next_best_action: z.string().nullable(),
  confidence: z.number().int().min(0).max(100).default(75),
});

export type PreCallBriefResult = z.infer<typeof preCallBriefResultSchema>;
