import { z } from "zod";

/**
 * Zod schema for the Call Processing Agent's output (Master Spec
 * Section 6.2 Agent 3 / src/types/ai.ts's CallProcessingResult shape).
 * This is the schema executeAgent() validates the AI's raw response
 * against — malformed output never reaches the database.
 */
export const callProcessingResultSchema = z.object({
  crm_notes: z.string(),
  summary: z.string(),
  sentiment: z.enum(["positive", "neutral", "negative", "unknown"]),
  interest_level: z.number().int().min(0).max(100),

  pain_points: z.array(z.string()).default([]),
  buying_signals: z.array(z.string()).default([]),
  objections: z.array(z.string()).default([]),
  promises_made: z.array(z.string()).default([]),
  promises_received: z.array(z.string()).default([]),
  key_quotes: z.array(z.string()).default([]),

  company_updates: z
    .object({
      fleet_size: z.number().int().min(0).nullable().optional(),
      currently_hiring: z.boolean().nullable().optional(),
      has_internal_recruiter: z.boolean().nullable().optional(),
      outsources_recruiting: z.boolean().nullable().optional(),
      recruitment_vendor: z.string().nullable().optional(),
      owner_name: z.string().nullable().optional(),
      number_of_stations: z.number().int().min(0).nullable().optional(),
      service_area: z.string().nullable().optional(),
      suggested_stage: z
        .enum([
          "raw", "researched", "contacted", "engaged", "qualified",
          "proposal_sent", "negotiating", "won", "lost", "churned", "inactive",
        ])
        .nullable()
        .optional(),
    })
    .default({}),

  contact_updates: z
    .object({
      title: z.string().nullable().optional(),
      role: z.string().nullable().optional(),
      preferred_contact_method: z.enum(["call", "email", "linkedin", "sms"]).nullable().optional(),
      best_time_to_call: z.string().nullable().optional(),
      personality_notes: z.string().nullable().optional(),
      communication_style: z.string().nullable().optional(),
    })
    .default({}),

  action_items: z
    .array(
      z.object({
        title: z.string(),
        description: z.string().nullable().optional(),
        due_date: z.string().nullable().optional(),
        priority: z.number().int().min(1).max(5).default(3),
        action_type: z.enum([
          "follow_up_call", "send_email", "send_proposal", "linkedin", "research", "other",
        ]),
      })
    )
    .default([]),

  follow_up_date: z.string().nullable().optional(),
  outcome: z.enum([
    "connected", "voicemail", "no_answer", "gatekeeper", "callback_scheduled",
    "meeting_scheduled", "interested", "not_interested", "wrong_number",
    "do_not_call", "already_outsourcing", "has_internal_recruiter", "other",
  ]),
  confidence: z.number().int().min(0).max(100).default(75),
});

export type CallProcessingResult = z.infer<typeof callProcessingResultSchema>;
