import { z } from "zod";

/** Zod schema for the standalone Email Composer's AI-assist output
 * (Module 8 — distinct from email-generation@1.0.0's 6-variant
 * post-call follow-up; this generates ONE email of a specified type,
 * on demand, not tied to a just-processed call). */
export const EMAIL_TYPES = [
  "introduction", "follow_up", "meeting_request", "thank_you",
  "cold_outreach", "relationship_follow_up", "recruiting",
  "proposal_follow_up", "re_engagement", "custom",
] as const;

export const emailComposerResultSchema = z.object({
  subject: z.string().min(1).max(200),
  body_html: z.string().min(1),
  confidence: z.number().int().min(0).max(100).default(75),
});

export type EmailComposerResult = z.infer<typeof emailComposerResultSchema>;
export type EmailType = (typeof EMAIL_TYPES)[number];
