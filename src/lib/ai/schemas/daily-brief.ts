import { z } from "zod";

/**
 * Zod schema for the Sales Manager Agent's output (prompt-registry.ts
 * id: "daily-brief", registered by Module 6). Matches
 * `vanessa-master-spec.md` Section 5's `DailyBriefResult` interface
 * exactly — this completes infrastructure the spec and Module 6/2
 * already provisioned (DL-029), not a fresh design.
 */
export const dailyBriefResultSchema = z.object({
  priorities: z
    .array(
      z.object({
        company_id: z.string(),
        company_name: z.string(),
        reason: z.string(),
        suggested_action: z.string(),
      })
    )
    .default([]),
  follow_ups_due: z
    .array(
      z.object({
        action_item_id: z.string(),
        company_name: z.string(),
        contact_name: z.string(),
        description: z.string(),
        due_date: z.string(),
      })
    )
    .default([]),
  hot_leads: z
    .array(
      z.object({
        company_id: z.string(),
        company_name: z.string(),
        score: z.number(),
        reason: z.string(),
      })
    )
    .default([]),
  companies_changing: z
    .array(
      z.object({
        company_id: z.string(),
        company_name: z.string(),
        change: z.string(),
      })
    )
    .default([]),
  recommendations: z.array(z.string()).default([]),
  stats: z.object({
    total_companies: z.number().int().min(0),
    total_contacts: z.number().int().min(0),
    calls_this_week: z.number().int().min(0),
    emails_this_week: z.number().int().min(0),
    pending_follow_ups: z.number().int().min(0),
    overdue_items: z.number().int().min(0),
  }),
  full_brief: z.string(),
});

export type DailyBriefResult = z.infer<typeof dailyBriefResultSchema>;
