import type { Database } from "@/types/database";

export type LeadImport = Database["public"]["Tables"]["lead_imports"]["Row"];
export type LeadImportInsert = Database["public"]["Tables"]["lead_imports"]["Insert"];

/** Mirrors Master Spec Section 5's CompanyType field list — every
 * company field a CSV column can be mapped onto. `null` means "don't
 * import this field" (the mapping UI's default for unmatched columns). */
export interface ImportColumnMapping {
  name: string | null;
  company_type: string | null;
  dot_number: string | null;
  mc_number: string | null;
  fleet_size: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address_line1: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  owner_name: string | null;
  currently_hiring: string | null;
  has_internal_recruiter: string | null;
  outsources_recruiting: string | null;
  notes: string | null;
}

export const IMPORTABLE_FIELDS: { key: keyof ImportColumnMapping; label: string; required: boolean }[] = [
  { key: "name", label: "Company name", required: true },
  { key: "company_type", label: "Company type", required: false },
  { key: "dot_number", label: "DOT number", required: false },
  { key: "mc_number", label: "MC number", required: false },
  { key: "fleet_size", label: "Fleet size", required: false },
  { key: "phone", label: "Phone", required: false },
  { key: "email", label: "Email", required: false },
  { key: "website", label: "Website", required: false },
  { key: "address_line1", label: "Address", required: false },
  { key: "city", label: "City", required: false },
  { key: "state", label: "State", required: false },
  { key: "zip", label: "ZIP", required: false },
  { key: "owner_name", label: "Owner name", required: false },
  { key: "currently_hiring", label: "Currently hiring (yes/no)", required: false },
  { key: "has_internal_recruiter", label: "Has internal recruiter (yes/no)", required: false },
  { key: "outsources_recruiting", label: "Outsources recruiting (yes/no)", required: false },
  { key: "notes", label: "Notes", required: false },
];

/** Genuinely a JSON value — stored directly in lead_imports.errors
 * (jsonb). The index signature matches Json's own object-branch shape
 * exactly, so this is structurally assignable to Json with no cast. */
export interface ImportRowError {
  [key: string]: string | number | undefined;
  row: number;
  type: "duplicate" | "validation" | "database";
  message: string;
}

export interface ParseImportResult {
  importId: string;
  headers: string[];
  preview: Record<string, string>[];
  totalRows: number;
  duplicateFileWarning: { importedAt: string; importedCount: number } | null;
}

export interface ExecuteImportResult {
  imported: number;
  skipped: number;
  errors: ImportRowError[];
}
