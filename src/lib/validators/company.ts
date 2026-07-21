import { z } from "zod";

/**
 * Company validators (Development-Guide.md naming: <domain><Verb>Schema).
 * companyCreateSchema matches Master Spec Section 8 with one addition:
 * empty-string coercion to null for optional email/website/phone fields,
 * since HTML forms submit "" rather than omitting the field, and "" is
 * not a valid email/url under Zod's own validators.
 */

const emptyToNull = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? null : val;

export const companyCreateSchema = z.object({
  name: z.string().trim().min(1, "Company name is required").max(255),
  company_type: z
    .enum([
      "amazon_dsp",
      "amazon_freight",
      "fedex_linehaul",
      "fedex_pickup_delivery",
      "other",
    ])
    .default("other"),
  dot_number: z.preprocess(emptyToNull, z.string().max(20).nullable().optional()),
  mc_number: z.preprocess(emptyToNull, z.string().max(20).nullable().optional()),
  fleet_size: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
    z.number().int().min(0).nullable().optional()
  ),
  phone: z.preprocess(emptyToNull, z.string().max(20).nullable().optional()),
  email: z.preprocess(
    emptyToNull,
    z.string().email("Enter a valid email").nullable().optional()
  ),
  website: z.preprocess(
    emptyToNull,
    z.string().url("Enter a valid URL, including https://").nullable().optional()
  ),
  address_line1: z.preprocess(emptyToNull, z.string().max(255).nullable().optional()),
  city: z.preprocess(emptyToNull, z.string().max(100).nullable().optional()),
  state: z.preprocess(emptyToNull, z.string().max(50).nullable().optional()),
  zip: z.preprocess(emptyToNull, z.string().max(20).nullable().optional()),
  owner_name: z.preprocess(emptyToNull, z.string().max(255).nullable().optional()),
  has_internal_recruiter: z.boolean().nullable().optional(),
  currently_hiring: z.boolean().nullable().optional(),
  outsources_recruiting: z.boolean().nullable().optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  notes: z.preprocess(emptyToNull, z.string().max(5000).nullable().optional()),
  source: z
    .enum([
      "manual",
      "import",
      "quo_transcript",
      "ai_research",
      "ai_inference",
      "n8n_automation",
      "api",
    ])
    .default("manual"),
});

export const companyUpdateSchema = companyCreateSchema.partial().extend({
  lead_stage: z
    .enum([
      "raw", "researched", "contacted", "engaged", "qualified",
      "proposal_sent", "negotiating", "won", "lost", "churned", "inactive",
    ])
    .optional(),
  is_active: z.boolean().optional(),
});

export const companyFiltersSchema = z.object({
  search: z.string().trim().max(200).optional(),
  companyType: z
    .enum(["amazon_dsp", "amazon_freight", "fedex_linehaul", "fedex_pickup_delivery", "other"])
    .optional(),
  leadStage: z
    .enum([
      "raw", "researched", "contacted", "engaged", "qualified",
      "proposal_sent", "negotiating", "won", "lost", "churned", "inactive",
    ])
    .optional(),
  state: z.string().trim().max(50).optional(),
  isActive: z.boolean().optional(),
});

export const companyIdSchema = z.string().uuid("Invalid company id");

export type CompanyCreateInput = z.infer<typeof companyCreateSchema>;
export type CompanyUpdateInput = z.infer<typeof companyUpdateSchema>;
export type CompanyFiltersInput = z.infer<typeof companyFiltersSchema>;
