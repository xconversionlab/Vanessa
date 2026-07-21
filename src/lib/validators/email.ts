import { z } from "zod";
import { EMAIL_TYPES } from "@/lib/ai/schemas/email-composer";

const emptyToNull = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? val.trim() || null : val;

export const emailDraftSchema = z.object({
  company_id: z.string().uuid(),
  contact_id: z.string().uuid().nullable().optional(),
  to_email: z.string().email("Enter a valid recipient email"),
  to_name: z.string().max(200).nullable().optional(),
  cc: z.array(z.string().email()).max(10).optional().default([]),
  bcc: z.array(z.string().email()).max(10).optional().default([]),
  subject: z.string().trim().min(1, "Subject is required").max(300),
  body: z.string().trim().min(1, "Body is required"),
  template_id: z.string().uuid().nullable().optional(),
  ai_generated: z.boolean().optional().default(false),
  ai_email_type: z.enum(EMAIL_TYPES).nullable().optional(),
  variant: z.string().default("professional"),
});

export const generateEmailSchema = z.object({
  company_id: z.string().uuid(),
  contact_id: z.string().uuid().nullable().optional(),
  email_type: z.enum(EMAIL_TYPES),
  custom_instructions: z.preprocess(emptyToNull, z.string().max(2000).nullable().optional()),
});

export const queueEmailSchema = z.object({
  email_id: z.string().uuid(),
  scheduled_at: z.string().datetime().nullable().optional(),
});

export const emailTemplateSchema = z.object({
  name: z.string().trim().min(1, "Template name is required").max(200),
  category: z.preprocess(emptyToNull, z.enum(EMAIL_TYPES).nullable().optional()),
  folder: z.preprocess(emptyToNull, z.string().max(100).nullable().optional()),
  subject: z.string().trim().min(1, "Subject is required").max(300),
  body: z.string().trim().min(1, "Body is required"),
  is_favorite: z.boolean().optional().default(false),
});

export const emailIdSchema = z.string().uuid("Invalid email id");
export const templateIdSchema = z.string().uuid("Invalid template id");

export const emailSearchSchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.string().optional(),
  companyId: z.string().uuid().optional(),
  contactId: z.string().uuid().optional(),
  templateId: z.string().uuid().optional(),
  provider: z.string().optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
});

export type EmailDraftInput = z.infer<typeof emailDraftSchema>;
export type GenerateEmailInput = z.infer<typeof generateEmailSchema>;
export type EmailTemplateInput = z.infer<typeof emailTemplateSchema>;
export type EmailSearchInput = z.infer<typeof emailSearchSchema>;
