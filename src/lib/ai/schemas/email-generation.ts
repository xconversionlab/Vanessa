import { z } from "zod";

/** Zod schema for the Email Agent's output (Master Spec Section 6.2
 * Agent 4 / src/types/ai.ts's EmailGenerationResult shape). */
export const emailVariantSchema = z.object({
  variant: z.enum(["professional", "friendly", "executive", "linkedin", "sms", "proposal"]),
  subject: z.string().nullable(),
  body: z.string().min(1),
});

export const emailGenerationResultSchema = z.object({
  variants: z.array(emailVariantSchema).min(1),
  confidence: z.number().int().min(0).max(100).default(75),
});

export type EmailGenerationResult = z.infer<typeof emailGenerationResultSchema>;
