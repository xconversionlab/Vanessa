import { z } from "zod";

const emptyToNull = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? null : val;

// Literal tuple (not the shared COACHING_DIMENSIONS array) so Zod infers
// the real CoachingDimension literal union, not a widened `string`.
const dimensionEnum = z.enum([
  "energy", "confidence", "listening", "discovery", "rapport",
  "empathy", "questions", "closing", "professionalism",
]);

const OUTCOME_VALUES = [
  "connected", "voicemail", "no_answer", "gatekeeper", "callback_scheduled",
  "meeting_scheduled", "interested", "not_interested", "wrong_number",
  "do_not_call", "already_outsourcing", "has_internal_recruiter", "other",
] as const;

export const coachingGoalSchema = z.object({
  dimension: z.preprocess(emptyToNull, dimensionEnum.nullable().optional()),
  target_score: z.number().int().min(1).max(10),
  target_date: z.preprocess(emptyToNull, z.string().nullable().optional()),
  note: z.preprocess(emptyToNull, z.string().max(500).nullable().optional()),
});

export const coachingSearchSchema = z.object({
  search: z.string().trim().max(200).optional(),
  companyId: z.string().uuid().optional(),
  contactId: z.string().uuid().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  minScore: z.number().int().min(1).max(10).optional(),
  maxScore: z.number().int().min(1).max(10).optional(),
  dimension: dimensionEnum.optional(),
  outcome: z.enum(OUTCOME_VALUES).optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
});

export const coachingGoalIdSchema = z.string().uuid("Invalid goal id");
export const interactionIdSchema = z.string().uuid("Invalid interaction id");

export type CoachingGoalInput = z.infer<typeof coachingGoalSchema>;
export type CoachingSearchInput = z.infer<typeof coachingSearchSchema>;
