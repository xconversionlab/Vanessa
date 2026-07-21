import { z } from "zod";
import { companyIdSchema } from "@/lib/validators/company";

export { companyIdSchema };

export const leadSearchSchema = z.object({
  search: z.string().trim().max(200).optional(),
  dotNumber: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  state: z.string().trim().optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
});

export type LeadSearchInput = z.infer<typeof leadSearchSchema>;
