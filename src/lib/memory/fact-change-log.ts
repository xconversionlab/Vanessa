import "server-only";
import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Writes fact_change_log rows for whatever fields actually changed
 * (Module 10, DL-021). Called immediately before the existing
 * companies/contacts UPDATE in approveCompanyUpdates/
 * approveContactUpdates (Module 7) — this function does not decide
 * which fields are approved or how; it only preserves what the value
 * was before an already-approved change overwrites it. Fields whose
 * old and new values are identical are skipped (not a "change").
 * Best-effort: a logging failure never blocks the actual fact update.
 */
export async function logFactChanges(params: {
  supabase: SupabaseClient;
  userId: string;
  companyId?: string | null;
  contactId?: string | null;
  sourceInteractionId: string;
  oldValues: Record<string, unknown>;
  newValues: Record<string, unknown>;
}): Promise<void> {
  const { supabase, userId, companyId, contactId, sourceInteractionId, oldValues, newValues } = params;

  const rows: {
    user_id: string;
    company_id: string | null;
    contact_id: string | null;
    source_interaction_id: string;
    field_name: string;
    old_value: string | null;
    new_value: string | null;
  }[] = [];

  for (const [field, newValue] of Object.entries(newValues)) {
    if (newValue === undefined) continue;
    const oldValue = oldValues[field];
    const oldStr = stringify(oldValue);
    const newStr = stringify(newValue);
    if (oldStr === newStr) continue; // not actually a change

    rows.push({
      user_id: userId,
      company_id: companyId ?? null,
      contact_id: contactId ?? null,
      source_interaction_id: sourceInteractionId,
      field_name: field,
      old_value: oldStr,
      new_value: newStr,
    });
  }

  if (rows.length === 0) return;

  try {
    await supabase.from("fact_change_log").insert(rows);
  } catch {
    // Best-effort — never block the actual fact update over a logging failure.
  }
}

function stringify(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  return String(value);
}
