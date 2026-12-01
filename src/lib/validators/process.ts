import { z } from "zod";

export const MAX_TRANSCRIPT_CHARS = 100_000;
export const MAX_SUMMARY_CHARS = 20_000;

export const processCallSchema = z.object({
  transcript: z
    .string()
    .trim()
    .min(10, "Transcript must be at least 10 characters")
    .max(MAX_TRANSCRIPT_CHARS, `Transcript is too long (max ${MAX_TRANSCRIPT_CHARS.toLocaleString()} characters)`),
  summary: z
    .string()
    .trim()
    .max(MAX_SUMMARY_CHARS, `Summary is too long (max ${MAX_SUMMARY_CHARS.toLocaleString()} characters)`)
    .optional()
    .default(""),
  company_id: z.string().uuid("Select a company"),
  contact_id: z.string().uuid().nullable().optional(),
  channel: z
    .enum(["call", "email", "linkedin", "sms", "meeting", "proposal", "note"])
    .default("call"),
  occurred_at: z.string().datetime().optional(),
});

export type ProcessCallInput = z.infer<typeof processCallSchema>;

export const interactionIdSchema = z.string().uuid("Invalid interaction id");
