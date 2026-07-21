"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { processCallSchema, interactionIdSchema } from "@/lib/validators/process";
import { processCallPipeline, ProcessingError } from "@/lib/process/universal-processor";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { ProcessCallResult } from "@/types/process";
import type { Company, CompanyUpdate } from "@/types/company";
import type { Contact, ContactUpdate } from "@/types/contact";
import { extractHints } from "@/lib/entity-resolution/extract-hints";
import { matchCompany } from "@/lib/entity-resolution/match-company";
import { logFactChanges } from "@/lib/memory/fact-change-log";
import { matchContact } from "@/lib/entity-resolution/match-contact";
import type { CompanyMatchResult, ContactMatchResult } from "@/lib/entity-resolution";

/**
 * Universal Processing Server Action (Module 7). A thin wrapper around
 * src/lib/process/universal-processor.ts — this file does NOT
 * reimplement any pipeline logic itself (Development-Guide.md: one
 * implementation, not two). Its only job is the standard Server Action
 * boundary: Zod-validate, re-derive session, translate thrown
 * ProcessingErrors into ActionResult failures.
 */
export async function processCall(input: unknown): Promise<ActionResult<ProcessCallResult>> {
  const parsed = processCallSchema.safeParse(input);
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

  try {
    const result = await processCallPipeline(supabase, user.id, parsed.data);
    revalidatePath("/process");
    revalidatePath(`/companies/${parsed.data.company_id}`);
    if (parsed.data.contact_id) revalidatePath(`/contacts/${parsed.data.contact_id}`);
    return ok(result);
  } catch (err) {
    if (err instanceof ProcessingError) {
      return fail(err.message, err.code);
    }
    return fail("Something went wrong while processing this call. Try again.", "UNKNOWN");
  }
}

/**
 * Stage 5's approval gate (Universal Processing Contract, DL-001).
 * Applies the AI's PROPOSED company field updates from a specific
 * interaction to the real companies row — only after explicit user
 * approval. Only whitelisted, non-null fields from the proposal are
 * applied; anything the AI didn't propose is left untouched.
 */
export async function approveCompanyUpdates(
  interactionId: string
): Promise<ActionResult<Company>> {
  const parsedId = interactionIdSchema.safeParse(interactionId);
  if (!parsedId.success) {
    return fail("Invalid interaction id", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { data: interaction, error: fetchError } = await supabase
    .from("interactions")
    .select("company_id, ai_company_updates")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (fetchError || !interaction) {
    return fail("Interaction not found", "NOT_FOUND");
  }
  if (!interaction.company_id) {
    return fail("This call isn't linked to a company", "VALIDATION_ERROR");
  }

  const proposal = interaction.ai_company_updates as Record<string, unknown> | null;
  if (!proposal || Object.keys(proposal).length === 0) {
    return fail("No proposed updates to approve", "VALIDATION_ERROR");
  }

  const ALLOWED_FIELDS = [
    "fleet_size", "currently_hiring", "has_internal_recruiter",
    "outsources_recruiting", "recruitment_vendor", "owner_name",
    "number_of_stations", "service_area",
  ] as const;

  const update: CompanyUpdate = { source: "quo_transcript" };
  for (const field of ALLOWED_FIELDS) {
    const value = proposal[field];
    if (value === undefined || value === null) continue;
    switch (field) {
      case "fleet_size":
      case "number_of_stations":
        if (typeof value === "number") update[field] = value;
        break;
      case "currently_hiring":
      case "has_internal_recruiter":
      case "outsources_recruiting":
        if (typeof value === "boolean") update[field] = value;
        break;
      case "recruitment_vendor":
      case "owner_name":
      case "service_area":
        if (typeof value === "string") update[field] = value;
        break;
    }
  }
  const LEAD_STAGES = [
    "raw", "researched", "contacted", "engaged", "qualified",
    "proposal_sent", "negotiating", "won", "lost", "churned", "inactive",
  ] as const;
  const isLeadStage = (v: unknown): v is (typeof LEAD_STAGES)[number] =>
    typeof v === "string" && (LEAD_STAGES as readonly string[]).includes(v);

  if (isLeadStage(proposal.suggested_stage)) {
    update.lead_stage = proposal.suggested_stage;
    update.stage_changed_at = new Date().toISOString();
  }

  // Module 10 (DL-021): capture the pre-change values before they're
  // overwritten, so fact changes are preserved as history rather than
  // silently lost. Purely additive — does not affect which fields are
  // approved or the update itself.
  const changedFieldNames = Object.keys(update).filter((f) => f !== "source");
  if (changedFieldNames.length > 0) {
    const { data: currentCompany } = await supabase
      .from("companies")
      .select("*")
      .eq("id", interaction.company_id)
      .maybeSingle();

    if (currentCompany) {
      await logFactChanges({
        supabase,
        userId: user.id,
        companyId: interaction.company_id,
        sourceInteractionId: parsedId.data,
        oldValues: currentCompany as Record<string, unknown>,
        newValues: update as Record<string, unknown>,
      });
    }
  }

  const { data: updatedCompany, error: updateError } = await supabase
    .from("companies")
    .update(update)
    .eq("id", interaction.company_id)
    .select("*")
    .maybeSingle();

  if (updateError || !updatedCompany) {
    return fail("Couldn't apply the updates. Try again.", "DATABASE_ERROR");
  }

  revalidatePath(`/companies/${interaction.company_id}`);
  return ok(updatedCompany);
}

/** Contact-side counterpart to approveCompanyUpdates — same
 * proposal-then-approve pattern (DL-001), same whitelist discipline. */
export async function approveContactUpdates(
  interactionId: string
): Promise<ActionResult<Contact>> {
  const parsedId = interactionIdSchema.safeParse(interactionId);
  if (!parsedId.success) {
    return fail("Invalid interaction id", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { data: interaction, error: fetchError } = await supabase
    .from("interactions")
    .select("contact_id, ai_contact_updates")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (fetchError || !interaction) {
    return fail("Interaction not found", "NOT_FOUND");
  }
  if (!interaction.contact_id) {
    return fail("This call isn't linked to a contact", "VALIDATION_ERROR");
  }

  const proposal = interaction.ai_contact_updates as Record<string, unknown> | null;
  if (!proposal || Object.keys(proposal).length === 0) {
    return fail("No proposed updates to approve", "VALIDATION_ERROR");
  }

  const PREFERRED_METHODS = ["call", "email", "linkedin", "sms"] as const;
  const isPreferredMethod = (v: unknown): v is (typeof PREFERRED_METHODS)[number] =>
    typeof v === "string" && (PREFERRED_METHODS as readonly string[]).includes(v);

  const update: ContactUpdate = { source: "quo_transcript" };
  if (typeof proposal.title === "string") update.title = proposal.title;
  if (typeof proposal.role === "string") update.role = proposal.role;
  if (typeof proposal.best_time_to_call === "string") update.best_time_to_call = proposal.best_time_to_call;
  if (isPreferredMethod(proposal.preferred_contact_method)) {
    update.preferred_contact_method = proposal.preferred_contact_method;
  }
  if (typeof proposal.communication_style === "string") {
    update.ai_communication_style = proposal.communication_style;
  }
  if (typeof proposal.personality_notes === "string") {
    update.ai_summary = proposal.personality_notes;
  }

  // Module 10 (DL-021): same additive history-preservation hook as
  // approveCompanyUpdates above.
  const changedContactFields = Object.keys(update).filter((f) => f !== "source");
  if (changedContactFields.length > 0) {
    const { data: currentContact } = await supabase
      .from("contacts")
      .select("*")
      .eq("id", interaction.contact_id)
      .maybeSingle();

    if (currentContact) {
      await logFactChanges({
        supabase,
        userId: user.id,
        contactId: interaction.contact_id,
        sourceInteractionId: parsedId.data,
        oldValues: currentContact as Record<string, unknown>,
        newValues: update as Record<string, unknown>,
      });
    }
  }

  const { data: updatedContact, error: updateError } = await supabase
    .from("contacts")
    .update(update)
    .eq("id", interaction.contact_id)
    .select("*")
    .maybeSingle();

  if (updateError || !updatedContact) {
    return fail("Couldn't apply the updates. Try again.", "DATABASE_ERROR");
  }

  revalidatePath(`/contacts/${interaction.contact_id}`);
  return ok(updatedContact);
}

/**
 * Stage 0 of the Universal Processing Contract (Master Spec Section 18):
 * resolves company/contact from the raw transcript+summary text BEFORE
 * the user is asked to pick anything. Deterministic signals only
 * (phone, DOT number, email domain — extract-hints.ts). Section 18.1's
 * signal 5 (AI fuzzy matching for a company mentioned only by name in
 * free text) is registered in the prompt registry as
 * `entity-resolution@1.0.0` but not called from here yet: it needs a
 * live Claude API key to verify end-to-end, which this build
 * environment doesn't have — the same category of gap Module 6 already
 * flagged for its own framework ("compiles and integrates correctly;
 * first live AI verification happens when a real key is available").
 * Phone/DOT/email resolution alone still covers most real QUO
 * transcripts, which routinely include a callback number and often a
 * DOT number.
 */
export async function resolveEntities(
  transcript: string,
  summary: string
): Promise<
  ActionResult<{
    company: CompanyMatchResult;
    contact: ContactMatchResult;
  }>
> {
  if (!transcript || transcript.trim().length < 10) {
    return fail("Paste a transcript first", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const hints = extractHints(`${transcript}\n${summary ?? ""}`);

  const companyResult = await matchCompany(supabase, user.id, {
    phone: hints.phones[0] ?? null,
    dotNumber: hints.dotNumbers[0] ?? null,
    emailDomain: hints.emailDomains[0] ?? null,
  });

  const contactResult = await matchContact(supabase, user.id, {
    email: hints.emails[0] ?? null,
    phone: hints.phones[1] ?? hints.phones[0] ?? null,
    companyId: companyResult.autoMatch?.company.id ?? null,
  });

  return ok({ company: companyResult, contact: contactResult });
}
