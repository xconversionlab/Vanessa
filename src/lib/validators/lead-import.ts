import { z } from "zod";

/**
 * Validation for the import wizard. Two distinct schemas:
 * columnMappingSchema validates the user's header→field mapping;
 * importRowSchema validates one CSV row AFTER mapping has been applied
 * (i.e. it validates against company field names, not raw CSV headers).
 */

export const columnMappingSchema = z.object({
  name: z.string().min(1, "Map a column to Company name"),
  company_type: z.string().nullable().optional(),
  dot_number: z.string().nullable().optional(),
  mc_number: z.string().nullable().optional(),
  fleet_size: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
  address_line1: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  zip: z.string().nullable().optional(),
  owner_name: z.string().nullable().optional(),
  currently_hiring: z.string().nullable().optional(),
  has_internal_recruiter: z.string().nullable().optional(),
  outsources_recruiting: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

const COMPANY_TYPE_VALUES = [
  "amazon_dsp", "amazon_freight", "fedex_linehaul", "fedex_pickup_delivery", "other",
] as const;

function parseYesNo(value: string | undefined): boolean | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (["yes", "y", "true", "1"].includes(normalized)) return true;
  if (["no", "n", "false", "0"].includes(normalized)) return false;
  return null;
}

function normalizeCompanyType(value: string | undefined): (typeof COMPANY_TYPE_VALUES)[number] {
  if (!value) return "other";
  const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return (COMPANY_TYPE_VALUES as readonly string[]).includes(normalized)
    ? (normalized as (typeof COMPANY_TYPE_VALUES)[number])
    : "other";
}

/**
 * Parses a fleet size cell. Only converts values that are genuinely
 * numeric (optionally with thousands-separator commas, e.g. "1,234").
 * Anything else is returned unchanged as a string so importRowSchema's
 * z.number() check rejects it with a clear type error — NOT silently
 * stripped of non-digit characters and coerced, which would turn
 * garbage input like "not_a_number" into a plausible-looking but wrong
 * 0 (Number("") === 0, not NaN — a real bug caught during Module 5's
 * live verification against a deliberately messy sample dataset; see
 * docs/module-5-delivery.md Section 14).
 */
function parseFleetSizeCell(raw: string | undefined): unknown {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, "").trim();
  return /^\d+$/.test(cleaned) ? Number(cleaned) : raw;
}

/** Structural validation for one mapped row, applied before any duplicate
 * check or DB write (DL-010's documented validation order). */
export const importRowSchema = z.object({
  name: z.string().trim().min(1, "Company name is required"),
  company_type: z.enum(COMPANY_TYPE_VALUES).default("other"),
  dot_number: z.string().trim().max(20).nullable(),
  mc_number: z.string().trim().max(20).nullable(),
  fleet_size: z.number().int().min(0).nullable(),
  phone: z.string().trim().max(20).nullable(),
  email: z.string().trim().email().nullable().or(z.literal(null)),
  website: z.string().trim().max(255).nullable(),
  address_line1: z.string().trim().max(255).nullable(),
  city: z.string().trim().max(100).nullable(),
  state: z.string().trim().max(50).nullable(),
  zip: z.string().trim().max(20).nullable(),
  owner_name: z.string().trim().max(255).nullable(),
  currently_hiring: z.boolean().nullable(),
  has_internal_recruiter: z.boolean().nullable(),
  outsources_recruiting: z.boolean().nullable(),
  notes: z.string().trim().max(5000).nullable(),
});

export type ImportRowValidated = z.infer<typeof importRowSchema>;

/**
 * Applies a column mapping to one raw CSV row (string values keyed by
 * original header) and coerces into the shape importRowSchema expects.
 * Kept separate from importRowSchema itself so the "how do we read a
 * CSV cell" logic (yes/no parsing, number coercion, empty-string-to-null)
 * is in exactly one place.
 */
export function applyMapping(
  rawRow: Record<string, string>,
  mapping: z.infer<typeof columnMappingSchema>
): unknown {
  const get = (header: string | null | undefined): string | undefined => {
    if (!header) return undefined;
    const value = rawRow[header];
    return value && value.trim() !== "" ? value.trim() : undefined;
  };

  const fleetSizeCell = get(mapping.fleet_size);
  const fleetSize = parseFleetSizeCell(fleetSizeCell);

  return {
    name: get(mapping.name) ?? "",
    company_type: normalizeCompanyType(get(mapping.company_type)),
    dot_number: get(mapping.dot_number) ?? null,
    mc_number: get(mapping.mc_number) ?? null,
    fleet_size: fleetSize,
    phone: get(mapping.phone) ?? null,
    email: get(mapping.email) ?? null,
    website: get(mapping.website) ?? null,
    address_line1: get(mapping.address_line1) ?? null,
    city: get(mapping.city) ?? null,
    state: get(mapping.state) ?? null,
    zip: get(mapping.zip) ?? null,
    owner_name: get(mapping.owner_name) ?? null,
    currently_hiring: parseYesNo(get(mapping.currently_hiring)),
    has_internal_recruiter: parseYesNo(get(mapping.has_internal_recruiter)),
    outsources_recruiting: parseYesNo(get(mapping.outsources_recruiting)),
    notes: get(mapping.notes) ?? null,
  };
}

export const importIdSchema = z.string().uuid("Invalid import id");
