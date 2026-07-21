import type { Database } from "@/types/database";
import type { Company } from "@/types/company";

/**
 * Domain types for contacts. Same rule as company.ts (Development-
 * Guide.md's TypeScript Rules): re-export database.ts's generated shape
 * rather than redefining it, so the two can never drift.
 */
export type Contact = Database["public"]["Tables"]["contacts"]["Row"];
export type ContactInsert = Database["public"]["Tables"]["contacts"]["Insert"];
export type ContactUpdate = Database["public"]["Tables"]["contacts"]["Update"];

export type ContactCompanyLink =
  Database["public"]["Tables"]["contact_companies"]["Row"];

export interface ContactWithCompany extends Contact {
  primary_company: Pick<Company, "id" | "name" | "company_type"> | null;
}

export interface ContactCompanyHistoryEntry extends ContactCompanyLink {
  company: Pick<Company, "id" | "name" | "company_type"> | null;
}

export const CONTACT_ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  recruiter: "Recruiter",
  operations_manager: "Operations Manager",
  hr: "HR",
  dispatcher: "Dispatcher",
  other: "Other",
};

export const PREFERRED_CONTACT_METHOD_LABELS: Record<string, string> = {
  call: "Call",
  email: "Email",
  linkedin: "LinkedIn",
  sms: "Text",
};

export interface ContactFilters {
  search?: string;
  role?: string;
  companyId?: string;
  isActive?: boolean;
}
