"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  contactCreateSchema,
  contactUpdateSchema,
  contactFiltersSchema,
  contactIdSchema,
  linkContactSchema,
} from "@/lib/validators/contact";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type {
  Contact,
  ContactWithCompany,
  ContactCompanyHistoryEntry,
  ContactFilters,
  ContactUpdate,
} from "@/types/contact";
import type { Company } from "@/types/company";

/**
 * Contact Server Actions (Module 4). Follows the same Server Action
 * Rules as src/actions/companies.ts (Development-Guide.md): Zod-validate
 * first, session re-derived from cookies, RLS as the enforcement
 * boundary, ActionResult<T> always.
 *
 * IMPLEMENTATION NOTE — no embedded (`.select("*, company:companies(...)")`)
 * queries in this file. database.ts's generated table types carry an
 * empty `Relationships: []` (Module 2's introspection-based generator
 * doesn't extract FK relationship metadata — see docs/CHANGELOG.md's
 * Module 2 known limitations and DL-008's tracking of that debt).
 * Supabase's embedded-select type inference depends on that metadata to
 * resolve a joined shape safely; without it, an embedded select would
 * either fail to typecheck or require a manual type assertion to paper
 * over the gap. Rather than assert past a real type-safety gap, contact
 * profile data (contact + its linked company + its company history) is
 * assembled from separate, fully-typed queries and joined in application
 * code below. Revisit once database.ts is regenerated with real
 * Relationships data (Module 2's open item) — embedded selects can
 * replace this composition then, as a pure optimization, not a
 * correctness fix.
 */

export async function getContacts(
  filters: ContactFilters = {}
): Promise<ActionResult<ContactWithCompany[]>> {
  const parsed = contactFiltersSchema.safeParse(filters);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid filters", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { search, role, companyId, isActive } = parsed.data;

  let query = supabase
    .from("contacts")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(200);

  query = query.eq("is_active", isActive ?? true);
  if (role) query = query.eq("role", role);
  if (companyId) query = query.eq("primary_company_id", companyId);
  if (search) {
    const safe = search.replace(/[.,()]/g, "");
    query = query.or(
      `first_name.ilike.%${safe}%,last_name.ilike.%${safe}%,title.ilike.%${safe}%`
    );
  }

  const { data: contacts, error } = await query;
  if (error) {
    return fail("Couldn't load contacts. Try again.", "DATABASE_ERROR");
  }
  if (!contacts || contacts.length === 0) {
    return ok([]);
  }

  const companyIds = Array.from(
    new Set(contacts.map((c) => c.primary_company_id).filter((id): id is string => !!id))
  );

  const companiesById = new Map<string, Pick<Company, "id" | "name" | "company_type">>();
  if (companyIds.length > 0) {
    const { data: companies } = await supabase
      .from("companies")
      .select("id, name, company_type")
      .in("id", companyIds);
    for (const c of companies ?? []) {
      companiesById.set(c.id, c);
    }
  }

  const result: ContactWithCompany[] = contacts.map((contact) => ({
    ...contact,
    primary_company: contact.primary_company_id
      ? (companiesById.get(contact.primary_company_id) ?? null)
      : null,
  }));

  return ok(result);
}

export async function getContact(
  id: string
): Promise<ActionResult<ContactWithCompany & { history: ContactCompanyHistoryEntry[] }>> {
  const parsedId = contactIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid contact id", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { data: contact, error } = await supabase
    .from("contacts")
    .select("*")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (error) {
    return fail("Couldn't load that contact. Try again.", "DATABASE_ERROR");
  }
  if (!contact) {
    return fail("Contact not found", "NOT_FOUND");
  }

  const { data: historyRows } = await supabase
    .from("contact_companies")
    .select("*")
    .eq("contact_id", parsedId.data)
    .order("started_at", { ascending: false, nullsFirst: false });

  const companyIds = Array.from(
    new Set(
      [
        contact.primary_company_id,
        ...(historyRows ?? []).map((h) => h.company_id),
      ].filter((id): id is string => !!id)
    )
  );

  const companiesById = new Map<string, Pick<Company, "id" | "name" | "company_type">>();
  if (companyIds.length > 0) {
    const { data: companies } = await supabase
      .from("companies")
      .select("id, name, company_type")
      .in("id", companyIds);
    for (const c of companies ?? []) {
      companiesById.set(c.id, c);
    }
  }

  const history: ContactCompanyHistoryEntry[] = (historyRows ?? []).map((row) => ({
    ...row,
    company: companiesById.get(row.company_id) ?? null,
  }));

  return ok({
    ...contact,
    primary_company: contact.primary_company_id
      ? (companiesById.get(contact.primary_company_id) ?? null)
      : null,
    history,
  });
}

export async function createContact(input: unknown): Promise<ActionResult<Contact>> {
  const parsed = contactCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid input", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { company_id, role_at_company, ...contactFields } = parsed.data;

  const { data: contact, error } = await supabase
    .from("contacts")
    .insert({
      ...contactFields,
      user_id: user.id,
      primary_company_id: company_id ?? null,
    })
    .select("*")
    .single();

  if (error) {
    return fail("Couldn't create the contact. Try again.", "DATABASE_ERROR");
  }

  if (company_id) {
    const linkResult = await syncContactCompanyLink(
      supabase,
      contact.id,
      company_id,
      role_at_company ?? null
    );
    if (!linkResult.success) {
      // The contact itself was created successfully — surface the link
      // failure without discarding that (Section 17.2: partial success
      // still saves what worked), rather than rolling back the contact.
      return fail(
        "Contact was created, but linking it to the company failed. You can link it from the contact page.",
        "DATABASE_ERROR"
      );
    }
  }

  revalidatePath("/contacts");
  return ok(contact);
}

export async function updateContact(
  id: string,
  input: unknown
): Promise<ActionResult<Contact>> {
  const parsedId = contactIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid contact id", "VALIDATION_ERROR");
  }

  const parsed = contactUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid input", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { company_id, role_at_company, ...contactFields } = parsed.data;
  const updatePayload: ContactUpdate = { ...contactFields };

  // company_id is only present in the input when the form actually
  // submitted a company selector — undefined means "field not part of
  // this update", not "clear the company".
  const companyIdProvided = "company_id" in parsed.data;
  if (companyIdProvided) {
    updatePayload.primary_company_id = company_id ?? null;
  }

  const { data: contact, error } = await supabase
    .from("contacts")
    .update(updatePayload)
    .eq("id", parsedId.data)
    .select("*")
    .maybeSingle();

  if (error) {
    return fail("Couldn't update the contact. Try again.", "DATABASE_ERROR");
  }
  if (!contact) {
    return fail("Contact not found", "NOT_FOUND");
  }

  if (companyIdProvided && company_id) {
    await syncContactCompanyLink(supabase, contact.id, company_id, role_at_company ?? null);
  }

  revalidatePath("/contacts");
  revalidatePath(`/contacts/${parsedId.data}`);
  return ok(contact);
}

/**
 * Soft delete only — mirrors deleteCompany's reasoning (DL-006). A
 * contact's own facts (personality notes, communication style) and its
 * full contact_companies history are worth keeping even after the user
 * stops actively tracking them.
 */
export async function deleteContact(id: string): Promise<ActionResult<null>> {
  const parsedId = contactIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid contact id", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { error } = await supabase
    .from("contacts")
    .update({ is_active: false })
    .eq("id", parsedId.data);

  if (error) {
    return fail("Couldn't remove the contact. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/contacts");
  return ok(null);
}

/**
 * Moves a contact's current company while preserving history — the
 * database-level implementation of "if the contact changes companies,
 * the relationship stays" (Master Spec, Contact Page section). Exposed
 * as its own action for the contact profile's "change company" affordance,
 * and called internally by createContact/updateContact so there is one
 * implementation of this logic, not two.
 */
export async function linkContactToCompany(input: unknown): Promise<ActionResult<null>> {
  const parsed = linkContactSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid input", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { contactId, companyId, roleAtCompany } = parsed.data;

  const linkResult = await syncContactCompanyLink(supabase, contactId, companyId, roleAtCompany ?? null);
  if (!linkResult.success) {
    return linkResult;
  }

  const { error: updateError } = await supabase
    .from("contacts")
    .update({ primary_company_id: companyId })
    .eq("id", contactId);

  if (updateError) {
    return fail("Linked in history, but couldn't set it as the current company.", "DATABASE_ERROR");
  }

  revalidatePath(`/contacts/${contactId}`);
  return ok(null);
}

/**
 * Shared link-preserving logic: closes out the contact's currently-open
 * contact_companies row (if any, and if it's a different company), then
 * upserts the target company's row as current. Not exported — both
 * public actions above call this so the "preserve history on company
 * change" behavior has exactly one implementation.
 */
async function syncContactCompanyLink(
  supabase: Awaited<ReturnType<typeof createClient>>,
  contactId: string,
  companyId: string,
  roleAtCompany: string | null
): Promise<ActionResult<null>> {
  const { data: currentLinks } = await supabase
    .from("contact_companies")
    .select("id, company_id")
    .eq("contact_id", contactId)
    .eq("is_current", true);

  for (const link of currentLinks ?? []) {
    if (link.company_id !== companyId) {
      await supabase
        .from("contact_companies")
        .update({ is_current: false, ended_at: new Date().toISOString().slice(0, 10) })
        .eq("id", link.id);
    }
  }

  const { error: upsertError } = await supabase
    .from("contact_companies")
    .upsert(
      {
        contact_id: contactId,
        company_id: companyId,
        role_at_company: roleAtCompany,
        is_current: true,
        started_at: new Date().toISOString().slice(0, 10),
        ended_at: null,
      },
      { onConflict: "contact_id,company_id" }
    );

  if (upsertError) {
    return fail("Couldn't record the company link.", "DATABASE_ERROR");
  }

  return ok(null);
}
