"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  emailDraftSchema,
  generateEmailSchema,
  emailTemplateSchema,
  emailIdSchema,
  templateIdSchema,
  emailSearchSchema,
} from "@/lib/validators/email";
import { companyIdSchema } from "@/lib/validators/company";
import { sanitizeEmailHtml } from "@/lib/email/sanitize";
import { extractVariables, substituteVariables, validateTemplateVariables } from "@/lib/email/variables";
import { resolveVariableValues } from "@/lib/email/resolve-variables";
import { processEmailQueue } from "@/lib/email/queue";
import { executeAgent } from "@/lib/ai/agent";
import { buildEmailComposerPrompt } from "@/lib/ai/prompts/email-composer";
import { emailComposerResultSchema } from "@/lib/ai/schemas/email-composer";
import { buildCompanyContext, buildContactContext, buildInteractionsContext } from "@/lib/ai/context-builder";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { Email, EmailUpdate, EmailTemplate, EmailTemplateUpdate, EmailAnalytics } from "@/types/email";
import type { ProcessQueueResult } from "@/lib/email/queue";

/**
 * Email Server Actions (Module 8). Every email is created here as a
 * `draft` and moves through status transitions
 * (draft → queued → sending → sent/failed) as one row's lifecycle, not
 * a series of new rows — one source of truth per DL-015.
 */

// ── Draft ──────────────────────────────────────────────────────────

export async function createEmailDraft(input: unknown): Promise<ActionResult<Email>> {
  const parsed = emailDraftSchema.safeParse(input);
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

  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select("id")
    .eq("id", parsed.data.company_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (companyError || !company) {
    return fail("Company not found", "NOT_FOUND");
  }

  const sanitizedBody = sanitizeEmailHtml(parsed.data.body);

  const { data: email, error } = await supabase
    .from("emails")
    .insert({
      user_id: user.id,
      company_id: parsed.data.company_id,
      contact_id: parsed.data.contact_id ?? null,
      to_email: parsed.data.to_email,
      to_name: parsed.data.to_name ?? null,
      cc: parsed.data.cc,
      bcc: parsed.data.bcc,
      subject: parsed.data.subject,
      body: sanitizedBody,
      template_id: parsed.data.template_id ?? null,
      ai_generated: parsed.data.ai_generated,
      ai_email_type: parsed.data.ai_email_type ?? null,
      variant: parsed.data.variant,
      status: "draft",
      provider: "resend",
    })
    .select("*")
    .single();

  if (error || !email) {
    return fail("Couldn't save the draft. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/emails");
  return ok(email);
}

export async function updateEmailDraft(id: string, input: unknown): Promise<ActionResult<Email>> {
  const parsedId = emailIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid email id", "VALIDATION_ERROR");
  }
  const parsed = emailDraftSchema.partial().safeParse(input);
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

  // Only drafts can be edited — an already-queued/sent email is
  // immutable (editing a sent email would be a lie about what was
  // actually sent).
  const { data: existing } = await supabase
    .from("emails")
    .select("status")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!existing) {
    return fail("Email not found", "NOT_FOUND");
  }
  if (existing.status !== "draft") {
    return fail(`Can't edit an email that's already ${existing.status}.`, "VALIDATION_ERROR");
  }

  const update: EmailUpdate = { ...parsed.data };
  if (typeof update.body === "string") {
    update.body = sanitizeEmailHtml(update.body);
  }

  const { data: email, error } = await supabase
    .from("emails")
    .update(update)
    .eq("id", parsedId.data)
    .select("*")
    .maybeSingle();

  if (error || !email) {
    return fail("Couldn't update the draft. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/emails");
  return ok(email);
}

// ── Templates → Draft (variable substitution) ─────────────────────

/**
 * Applies a template to a company/contact: resolves the 5 supported
 * variables from real records and substitutes them into the template's
 * subject/body. Returns the resolved text — does NOT create an emails
 * row itself, so the composer can show the result in the editor for
 * further changes before saving as a draft (Draft stage of the
 * pipeline still owns the actual `emails` row creation).
 */
export async function applyEmailTemplate(
  templateId: string,
  companyId: string,
  contactId?: string | null
): Promise<ActionResult<{ subject: string; body: string }>> {
  const parsedTemplateId = templateIdSchema.safeParse(templateId);
  const parsedCompanyId = companyIdSchema.safeParse(companyId);
  if (!parsedTemplateId.success || !parsedCompanyId.success) {
    return fail("Invalid template or company id", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { data: template, error: templateError } = await supabase
    .from("email_templates")
    .select("subject, body")
    .eq("id", parsedTemplateId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (templateError || !template) {
    return fail("Template not found", "NOT_FOUND");
  }

  const { data: company } = await supabase
    .from("companies")
    .select("*")
    .eq("id", companyId)
    .eq("user_id", user.id)
    .maybeSingle();

  let contact = null;
  if (contactId) {
    const { data: contactRow } = await supabase
      .from("contacts")
      .select("*")
      .eq("id", contactId)
      .eq("user_id", user.id)
      .maybeSingle();
    contact = contactRow;
  }

  const { data: lastInteraction } = await supabase
    .from("interactions")
    .select("ai_summary")
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .order("occurred_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const ownerName = user.user_metadata?.full_name ?? "The team";
  const values = resolveVariableValues({
    company: company ?? null,
    contact,
    lastInteractionSummary: lastInteraction?.ai_summary ?? null,
    ownerName,
  });

  return ok({
    subject: substituteVariables(template.subject, values),
    body: substituteVariables(template.body, values),
  });
}

// ── AI Assist ──────────────────────────────────────────────────────

export async function generateEmailDraft(input: unknown): Promise<ActionResult<Email>> {
  const parsed = generateEmailSchema.safeParse(input);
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

  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select("*")
    .eq("id", parsed.data.company_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (companyError || !company) {
    return fail("Company not found", "NOT_FOUND");
  }

  let contact = null;
  if (parsed.data.contact_id) {
    const { data: contactRow } = await supabase
      .from("contacts")
      .select("*")
      .eq("id", parsed.data.contact_id)
      .eq("user_id", user.id)
      .maybeSingle();
    contact = contactRow;
  }

  const { data: recentInteractions } = await supabase
    .from("interactions")
    .select("channel, direction, occurred_at, outcome, ai_summary, ai_crm_notes, ai_pain_points, ai_buying_signals, ai_objections, ai_promises_made, ai_promises_received, ai_interest_level")
    .eq("company_id", parsed.data.company_id)
    .eq("user_id", user.id)
    .order("occurred_at", { ascending: false })
    .limit(5);

  const ownerName = user.user_metadata?.full_name ?? "The team";

  const prompt = buildEmailComposerPrompt({
    emailType: parsed.data.email_type,
    customInstructions: parsed.data.custom_instructions ?? undefined,
    companyContext: buildCompanyContext(company),
    contactContext: contact ? buildContactContext(contact) : "<contact>None linked</contact>",
    recentInteractionsContext: buildInteractionsContext(recentInteractions ?? []),
    ownerName,
  });

  const result = await executeAgent({
    promptId: "email-composer",
    systemPrompt: prompt.system,
    userMessage: prompt.user,
    outputSchema: emailComposerResultSchema,
    userId: user.id,
    refs: { companyId: parsed.data.company_id, contactId: parsed.data.contact_id ?? undefined },
  });

  if (!result.data) {
    return fail(
      result.audit.errorMessage ?? "Couldn't generate the email. Try again or write it manually.",
      "AI_ERROR"
    );
  }

  const sanitizedBody = sanitizeEmailHtml(result.data.body_html);

  const { data: email, error } = await supabase
    .from("emails")
    .insert({
      user_id: user.id,
      company_id: parsed.data.company_id,
      contact_id: parsed.data.contact_id ?? null,
      to_email: contact?.email ?? "",
      to_name: contact ? [contact.first_name, contact.last_name].filter(Boolean).join(" ") : null,
      subject: result.data.subject,
      body: sanitizedBody,
      ai_generated: true,
      ai_email_type: parsed.data.email_type,
      ai_confidence_meta: result.meta,
      variant: "professional",
      status: "draft",
      provider: "resend",
    })
    .select("*")
    .single();

  if (error || !email) {
    return fail("Generated the email but couldn't save it. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/emails");
  return ok(email);
}

// ── Approval → Queue ───────────────────────────────────────────────

/**
 * The approval gate: moves a draft to queued, creates the Interaction
 * timeline entry (Universal Processing Contract's "every email is an
 * Interaction," DL-015), and enqueues it for the background processor.
 * This is the one action that turns a draft into a real commitment —
 * everything before this is freely editable/discardable.
 */
export async function approveAndQueueEmail(
  emailId: string,
  scheduledAt?: string | null
): Promise<ActionResult<Email>> {
  const parsedId = emailIdSchema.safeParse(emailId);
  if (!parsedId.success) {
    return fail("Invalid email id", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { data: email, error: fetchError } = await supabase
    .from("emails")
    .select("*")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (fetchError || !email) {
    return fail("Email not found", "NOT_FOUND");
  }
  if (email.status !== "draft") {
    return fail(`This email is already ${email.status}.`, "VALIDATION_ERROR");
  }
  if (!email.to_email) {
    return fail("Add a recipient email before sending.", "VALIDATION_ERROR");
  }

  // Create the Interaction timeline entry — the single source of truth
  // for "this happened," per DL-015.
  const { data: interaction, error: interactionError } = await supabase
    .from("interactions")
    .insert({
      user_id: user.id,
      company_id: email.company_id,
      contact_id: email.contact_id,
      channel: "email",
      direction: "outbound",
      occurred_at: scheduledAt ?? new Date().toISOString(),
      ai_summary: email.subject,
      ai_crm_notes: `Email: ${email.subject}`,
      source: email.ai_generated ? "ai_inference" : "manual",
    })
    .select("id")
    .single();

  if (interactionError || !interaction) {
    return fail("Couldn't create the timeline entry. Try again.", "DATABASE_ERROR");
  }

  const idempotencyKey = `email-${email.id}`;

  const { data: updatedEmail, error: updateError } = await supabase
    .from("emails")
    .update({
      status: "queued",
      interaction_id: interaction.id,
      scheduled_at: scheduledAt ?? null,
      idempotency_key: idempotencyKey,
    })
    .eq("id", email.id)
    .select("*")
    .maybeSingle();

  if (updateError || !updatedEmail) {
    return fail("Couldn't queue the email. Try again.", "DATABASE_ERROR");
  }

  const { error: queueError } = await supabase.from("email_queue").insert({
    user_id: user.id,
    email_id: email.id,
    idempotency_key: idempotencyKey,
    next_attempt_at: scheduledAt ?? new Date().toISOString(),
  });

  if (queueError) {
    // Idempotency key collision means this email was already queued —
    // not a real error, just a duplicate-approval click. Anything else
    // is a real failure.
    if (!queueError.message.includes("duplicate") && !queueError.message.includes("idx_email_queue_idempotency")) {
      return fail("Couldn't add the email to the send queue. Try again.", "DATABASE_ERROR");
    }
  }

  revalidatePath("/emails");
  if (email.company_id) revalidatePath(`/companies/${email.company_id}`);
  if (email.contact_id) revalidatePath(`/contacts/${email.contact_id}`);
  return ok(updatedEmail);
}

export async function cancelQueuedEmail(emailId: string): Promise<ActionResult<null>> {
  const parsedId = emailIdSchema.safeParse(emailId);
  if (!parsedId.success) {
    return fail("Invalid email id", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { data: email } = await supabase
    .from("emails")
    .select("status")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!email) {
    return fail("Email not found", "NOT_FOUND");
  }
  if (email.status !== "queued") {
    return fail("Only queued emails can be cancelled.", "VALIDATION_ERROR");
  }

  await supabase.from("emails").update({ status: "cancelled" }).eq("id", parsedId.data);
  await supabase
    .from("email_queue")
    .update({ status: "cancelled" })
    .eq("email_id", parsedId.data)
    .eq("status", "pending");

  revalidatePath("/emails");
  return ok(null);
}

// ── Queue processing (invoked by cron or manually) ──────────────────

export async function runEmailQueue(): Promise<ActionResult<ProcessQueueResult>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const result = await processEmailQueue(supabase, user.id);
  revalidatePath("/emails");
  return ok(result);
}

// ── Templates ──────────────────────────────────────────────────────

export async function getEmailTemplates(): Promise<ActionResult<EmailTemplate[]>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { data, error } = await supabase
    .from("email_templates")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("is_favorite", { ascending: false })
    .order("updated_at", { ascending: false });

  if (error) {
    return fail("Couldn't load templates. Try again.", "DATABASE_ERROR");
  }
  return ok(data ?? []);
}

export async function createEmailTemplate(input: unknown): Promise<ActionResult<EmailTemplate>> {
  const parsed = emailTemplateSchema.safeParse(input);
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

  const sanitizedBody = sanitizeEmailHtml(parsed.data.body);
  const combinedText = `${parsed.data.subject} ${sanitizedBody}`;

  const validation = validateTemplateVariables(combinedText);
  if (!validation.valid) {
    return fail(
      `Unsupported variable(s): ${validation.unknownVariables.map((v) => `{{${v}}}`).join(", ")}. ` +
        `Supported: {{contact_name}}, {{company_name}}, {{relationship_score}}, {{last_interaction}}, {{owner_name}}.`,
      "VALIDATION_ERROR"
    );
  }

  const variables = extractVariables(combinedText);

  const { data: template, error } = await supabase
    .from("email_templates")
    .insert({
      user_id: user.id,
      name: parsed.data.name,
      category: parsed.data.category ?? null,
      folder: parsed.data.folder ?? null,
      subject: parsed.data.subject,
      body: sanitizedBody,
      variables,
      is_favorite: parsed.data.is_favorite,
    })
    .select("*")
    .single();

  if (error || !template) {
    return fail("Couldn't save the template. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/emails/templates");
  return ok(template);
}

export async function updateEmailTemplate(id: string, input: unknown): Promise<ActionResult<EmailTemplate>> {
  const parsedId = templateIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid template id", "VALIDATION_ERROR");
  }
  const parsed = emailTemplateSchema.partial().safeParse(input);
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

  const update: EmailTemplateUpdate = { ...parsed.data };
  if (typeof update.body === "string") {
    update.body = sanitizeEmailHtml(update.body);
  }
  if (update.body || update.subject) {
    const { data: current } = await supabase
      .from("email_templates")
      .select("subject, body")
      .eq("id", parsedId.data)
      .maybeSingle();
    const subject = (update.subject as string) ?? current?.subject ?? "";
    const body = (update.body as string) ?? current?.body ?? "";
    const combinedText = `${subject} ${body}`;

    const validation = validateTemplateVariables(combinedText);
    if (!validation.valid) {
      return fail(
        `Unsupported variable(s): ${validation.unknownVariables.map((v) => `{{${v}}}`).join(", ")}. ` +
          `Supported: {{contact_name}}, {{company_name}}, {{relationship_score}}, {{last_interaction}}, {{owner_name}}.`,
        "VALIDATION_ERROR"
      );
    }

    update.variables = extractVariables(combinedText);
  }

  const { data: template, error } = await supabase
    .from("email_templates")
    .update(update)
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error || !template) {
    return fail("Couldn't update the template. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/emails/templates");
  return ok(template);
}

export async function deleteEmailTemplate(id: string): Promise<ActionResult<null>> {
  const parsedId = templateIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid template id", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { error } = await supabase
    .from("email_templates")
    .update({ is_active: false })
    .eq("id", parsedId.data)
    .eq("user_id", user.id);

  if (error) {
    return fail("Couldn't delete the template. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/emails/templates");
  return ok(null);
}

export async function duplicateEmailTemplate(id: string): Promise<ActionResult<EmailTemplate>> {
  const parsedId = templateIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid template id", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { data: original, error: fetchError } = await supabase
    .from("email_templates")
    .select("*")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (fetchError || !original) {
    return fail("Template not found", "NOT_FOUND");
  }

  const { data: copy, error } = await supabase
    .from("email_templates")
    .insert({
      user_id: user.id,
      name: `${original.name} (copy)`,
      category: original.category,
      folder: original.folder,
      subject: original.subject,
      body: original.body,
      variables: original.variables,
      parent_template_id: original.id,
      version: 1,
    })
    .select("*")
    .single();

  if (error || !copy) {
    return fail("Couldn't duplicate the template. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/emails/templates");
  return ok(copy);
}

// ── Search ─────────────────────────────────────────────────────────

export async function searchEmails(filters: unknown = {}): Promise<ActionResult<Email[]>> {
  const parsed = emailSearchSchema.safeParse(filters);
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

  let query = supabase.from("emails").select("*").eq("user_id", user.id);

  if (parsed.data.status) query = query.eq("status", parsed.data.status);
  if (parsed.data.companyId) query = query.eq("company_id", parsed.data.companyId);
  if (parsed.data.contactId) query = query.eq("contact_id", parsed.data.contactId);
  if (parsed.data.templateId) query = query.eq("template_id", parsed.data.templateId);
  if (parsed.data.provider) query = query.eq("provider", parsed.data.provider);
  if (parsed.data.dateFrom) query = query.gte("created_at", parsed.data.dateFrom);
  if (parsed.data.dateTo) query = query.lte("created_at", parsed.data.dateTo);
  if (parsed.data.search) {
    const safe = parsed.data.search.replace(/[.,()]/g, "");
    query = query.or(`subject.ilike.%${safe}%,to_email.ilike.%${safe}%,to_name.ilike.%${safe}%`);
  }

  const { data, error } = await query.order("created_at", { ascending: false }).limit(200);
  if (error) {
    return fail("Couldn't search emails. Try again.", "DATABASE_ERROR");
  }
  return ok(data ?? []);
}

// ── Analytics ──────────────────────────────────────────────────────

export async function getEmailAnalytics(): Promise<ActionResult<EmailAnalytics>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { data: sentEmails, error } = await supabase
    .from("emails")
    .select("status, sent_at, delivered_at, opened_at, clicked_at, bounced_at, replied_at")
    .eq("user_id", user.id)
    .not("sent_at", "is", null);

  if (error) {
    return fail("Couldn't load analytics. Try again.", "DATABASE_ERROR");
  }

  const rows = sentEmails ?? [];
  const sent = rows.length;
  const delivered = rows.filter((r) => r.delivered_at).length;
  const opened = rows.filter((r) => r.opened_at).length;
  const clicked = rows.filter((r) => r.clicked_at).length;
  const bounced = rows.filter((r) => r.bounced_at).length;
  const replied = rows.filter((r) => r.replied_at).length;

  const replyTimes = rows
    .filter((r) => r.replied_at && r.sent_at)
    .map((r) => (new Date(r.replied_at!).getTime() - new Date(r.sent_at!).getTime()) / 3_600_000);
  const avgTimeToReplyHours =
    replyTimes.length > 0 ? replyTimes.reduce((a, b) => a + b, 0) / replyTimes.length : null;

  return ok({
    sent,
    delivered,
    opened,
    clicked,
    bounced,
    replied,
    openRate: sent > 0 ? Math.round((opened / sent) * 1000) / 10 : 0,
    clickRate: sent > 0 ? Math.round((clicked / sent) * 1000) / 10 : 0,
    bounceRate: sent > 0 ? Math.round((bounced / sent) * 1000) / 10 : 0,
    replyRate: sent > 0 ? Math.round((replied / sent) * 1000) / 10 : 0,
    avgTimeToReplyHours,
  });
}
