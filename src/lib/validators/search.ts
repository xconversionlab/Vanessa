import { z } from "zod";

const emptyToNull = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? null : val;

export const universalSearchSchema = z.object({
  query: z.string().trim().min(1, "Enter a search term").max(200),
  limit: z.number().int().min(1).max(50).default(20),
});

export const savedSearchSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  queryText: z.preprocess(emptyToNull, z.string().max(200).nullable().optional()),
  filters: z.record(z.string(), z.unknown()).default({}),
  isPinned: z.boolean().optional().default(false),
});

export const savedSearchIdSchema = z.string().uuid("Invalid saved search id");

export type UniversalSearchInput = z.infer<typeof universalSearchSchema>;
export type SavedSearchInput = z.infer<typeof savedSearchSchema>;
