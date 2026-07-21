import { z } from "zod";

export const processCallSchema = z.object({
  transcript: z.string().trim().min(10, "Transcript must be at least 10 characters"),
  summary: z.string().trim().optional().default(""),
  company_id: z.string().uuid("Select a company"),
  contact_id: z.string().uuid().nullable().optional(),
  channel: z
    .enum(["call", "email", "linkedin", "sms", "meeting", "proposal", "note"])
    .default("call"),
  occurred_at: z.string().datetime().optional(),
});

export type ProcessCallInput = z.infer<typeof processCallSchema>;

export const interactionIdSchema = z.string().uuid("Invalid interaction id");
