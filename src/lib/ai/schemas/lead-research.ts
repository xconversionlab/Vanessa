import { z } from "zod";

/**
 * Zod schema for the Lead Research Agent's output (prompt-registry.ts
 * id: "lead-research", already registered by Module 6). Matches
 * `vanessa-master-spec.md` Section 5's `LeadResearchResult` interface
 * structurally — this module completes infrastructure the spec and
 * Module 6 already anticipated, not a fresh design (DL-024).
 */
export const leadResearchResultSchema = z.object({
  fleet_size: z.number().int().min(0).nullable(),
  owner_name: z.string().nullable(),
  dot_info: z.record(z.string(), z.unknown()).default({}),
  decision_makers: z
    .array(
      z.object({
        name: z.string(),
        title: z.string(),
        linkedin_url: z.string().nullable().optional(),
      })
    )
    .default([]),
  hiring_signals: z.array(z.string()).default([]),
  recruitment_likelihood: z.number().int().min(0).max(100),
  opportunity_score: z.number().int().min(0).max(100),
  suggested_opener: z.string(),
  likely_objections: z.array(z.string()).default([]),
  confidence: z.number().int().min(0).max(100).default(75),
  research_summary: z.string(),
  sources: z.array(z.string()).default([]),
});

export type LeadResearchResult = z.infer<typeof leadResearchResultSchema>;
