import { z } from "zod";
export { companyIdSchema } from "@/lib/validators/company";

export const promiseIdSchema = z.string().uuid("Invalid promise id");

export const promiseStatusSchema = z.enum(["outstanding", "fulfilled", "broken", "cancelled"]);

export const relationshipSearchSchema = z.object({
  search: z.string().trim().max(200).optional(),
  companyId: z.string().uuid().optional(),
  contactId: z.string().uuid().optional(),
  promiseStatus: promiseStatusSchema.optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
});

export type RelationshipSearchInput = z.infer<typeof relationshipSearchSchema>;
