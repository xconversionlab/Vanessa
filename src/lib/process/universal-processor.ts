import "server-only";
import { executeAgent } from "@/lib/ai/agent";
import { createClient } from "@/lib/supabase/server";
import {
  buildCompanyContext,
  buildContactContext,
  buildInteractionsContext,
} from "@/lib/ai/context-builder";
import { buildCallProcessingPrompt } from "@/lib/ai/prompts/call-processing";
import { buildEmailGenerationPrompt } from "@/lib/ai/prompts/email-generation";
import { buildCoachingPrompt } from "@/lib/ai/prompts/coaching";
import { callProcessingResultSchema } from "@/lib/ai/schemas/call-processing";
import { emailGenerationResultSchema } from "@/lib/ai/schemas/email-generation";
import { coachingResultSchema } from "@/lib/ai/schemas/coaching";
import { calculateRelationshipScore } from "@/lib/ai/relationship-scoring";
import type { ProcessCallInput, ProcessCallResult, StageStatus } from "@/types/process";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * The Universal Processor service. Implements all 8 stages of the
 * Universal Processing Contract (docs/Architecture.md Section 5). This
 * is the ONLY place `processCall`-shaped logic lives — the Server
 * Action (src/actions/process.ts) is a thin ActionResult wrapper around
 * this function, never a second implementation.
 *
 * Every future ingestion pipeline (documents, emails, meeting notes)
 * reuses this file's SHAPE (the 8 stages, in order) but is its own
 * service file — this one is call-transcript-specific by design (Stage
 * 1's validation, Stage 2's context, and the prompts it calls are all
 * transcript-shaped). A generic "ingest anything" abstraction is
 * explicitly NOT built here — Development-Guide.md's "add an
 * abstraction when a second concrete case exists, not before" — the
 * CONTRACT is the reusable part; a shared code abstraction is a Phase 2
 * concern once a second ingestion type actually exists.
 */
export async function processCallPipeline(
  supabase: SupabaseClient,
  userId: string,
  input: ProcessCallInput
): Promise<ProcessCallResult> {
  const stages: StageStatus[] = [];

  // ── Stage 1: Validate Input (ownership) ──────────────────────────
  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select("*")
    .eq("id", input.company_id)
    .eq("user_id", userId)
    .maybeSingle();

  if (companyError || !company) {
    throw new ProcessingError("NOT_FOUND", "Company not found");
  }

  let contact = null;
  if (input.contact_id) {
    const { data: contactRow, error: contactError } = await supabase
      .from("contacts")
      .select("*")
      .eq("id", input.contact_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (contactError || !contactRow) {
      throw new ProcessingError("NOT_FOUND", "Contact not found");
    }
    contact = contactRow;
  }

  // ── Stage 2: Context Builder ─────────────────────────────────────
  const { data: recentInteractions } = await supabase
    .from("interactions")
    .select("channel, direction, occurred_at, outcome, ai_summary, ai_crm_notes, ai_pain_points, ai_buying_signals, ai_objections, ai_promises_made, ai_promises_received, ai_interest_level")
    .eq("company_id", input.company_id)
    .eq("user_id", userId)
    .order("occurred_at", { ascending: false })
    .limit(5);

  const companyContext = buildCompanyContext(company);
  const contactContext = contact ? buildContactContext(contact) : "<contact>None linked</contact>";
  const historyContext = buildInteractionsContext(recentInteractions ?? []);

  // ── Stage 3a: Call Analysis (required, blocking) ─────────────────
  const callProcessingPrompt = buildCallProcessingPrompt({
    transcript: input.transcript,
    summary: input.summary ?? "",
    companyContext,
    contactContext,
    historyContext,
  });

  const callProcessingAI = await executeAgent({
    promptId: "call-processing",
    systemPrompt: callProcessingPrompt.system,
    userMessage: callProcessingPrompt.user,
    outputSchema: callProcessingResultSchema,
    userId,
    refs: { companyId: input.company_id, contactId: input.contact_id ?? undefined },
  });

  const auditRequestIds: string[] = [];

  if (!callProcessingAI.data) {
    stages.push({
      stage: "call_analysis",
      status: toFailureStageStatus(callProcessingAI.audit.status),
      message: callProcessingAI.audit.errorMessage,
    });

    // Contract requirement: the interaction row is the durable anchor —
    // it must exist even if Call Analysis fails entirely, so the user
    // can see "this call was logged" (docs/Architecture.md Section 5,
    // "Error recovery").
    const { data: bareInteraction, error: insertError } = await supabase
      .from("interactions")
      .insert({
        user_id: userId,
        company_id: input.company_id,
        contact_id: input.contact_id ?? null,
        channel: input.channel ?? "call",
        direction: "outbound",
        occurred_at: input.occurred_at ?? new Date().toISOString(),
        quo_transcript: input.transcript,
        quo_summary: input.summary ?? null,
        source: "quo_transcript",
      })
      .select("*")
      .single();

    if (insertError || !bareInteraction) {
      throw new ProcessingError("DATABASE_ERROR", "Couldn't save the call, and AI processing also failed.");
    }

    return {
      interaction: bareInteraction,
      actionItems: [],
      emails: [],
      coachingScores: [],
      coachingSummary: null,
      callProcessing: null,
      emailGeneration: null,
      coaching: null,
      companyUpdatesProposal: null,
      contactUpdatesProposal: null,
      stages,
      auditRequestIds,
    };
  }

  stages.push({ stage: "call_analysis", status: "success", message: null });
  // Normalized once here — Zod's z.infer output type for fields with
  // .default() is technically non-optional, but is inferred as
  // optional through executeAgent<T>'s generic ZodType<T> parameter
  // position in this Zod/TS version combination. Rather than fight
  // that inference quirk at every call site, every downstream use of
  // callResult reads from this single normalized object.
  const rawResult = callProcessingAI.data;
  const callResult = {
    ...rawResult,
    pain_points: rawResult.pain_points ?? [],
    buying_signals: rawResult.buying_signals ?? [],
    objections: rawResult.objections ?? [],
    promises_made: rawResult.promises_made ?? [],
    promises_received: rawResult.promises_received ?? [],
    key_quotes: rawResult.key_quotes ?? [],
    company_updates: rawResult.company_updates ?? {},
    contact_updates: rawResult.contact_updates ?? {},
    action_items: (rawResult.action_items ?? []).map((item) => ({
      ...item,
      priority: item.priority ?? 3,
    })),
    confidence: rawResult.confidence ?? 75,
  };

  // ── Stage 5 (partial): write the interaction + action items now,
  // so Stage 3c's optional agents can reference interaction_id, and so
  // this work is durable even if Stage 3c fails entirely. ────────────
  const { data: interaction, error: interactionError } = await supabase
    .from("interactions")
    .insert({
      user_id: userId,
      company_id: input.company_id,
      contact_id: input.contact_id ?? null,
      channel: input.channel ?? "call",
      direction: "outbound",
      occurred_at: input.occurred_at ?? new Date().toISOString(),
      outcome: callResult.outcome,
      quo_transcript: input.transcript,
      quo_summary: input.summary ?? null,
      ai_crm_notes: callResult.crm_notes,
      ai_summary: callResult.summary,
      ai_sentiment: callResult.sentiment,
      ai_interest_level: callResult.interest_level,
      ai_pain_points: callResult.pain_points,
      ai_buying_signals: callResult.buying_signals,
      ai_objections: callResult.objections,
      ai_promises_made: callResult.promises_made,
      ai_promises_received: callResult.promises_received,
      ai_key_quotes: callResult.key_quotes,
      ai_company_updates: callResult.company_updates,
      ai_contact_updates: callResult.contact_updates,
      ai_confidence_meta: callProcessingAI.meta,
      source: "quo_transcript",
    })
    .select("*")
    .single();

  if (interactionError || !interaction) {
    throw new ProcessingError("DATABASE_ERROR", "AI processing succeeded but saving the call failed.");
  }

  const actionItemRows = (callResult.action_items ?? []).map((item) => ({
    user_id: userId,
    interaction_id: interaction.id,
    company_id: input.company_id,
    contact_id: input.contact_id ?? null,
    title: item.title,
    description: item.description ?? null,
    due_date: item.due_date ?? null,
    priority: item.priority,
    action_type: item.action_type,
    source: "ai_inference" as const,
  }));

  let actionItems: ProcessCallResult["actionItems"] = [];
  if (actionItemRows.length > 0) {
    const { data: insertedItems } = await supabase.from("action_items").insert(actionItemRows).select("*");
    actionItems = insertedItems ?? [];
  }

  // Module 10 (DL-021): give each AI-extracted promise individual
  // identity and a trackable status — additive, doesn't change what
  // the AI extracts or how ai_promises_made/ai_promises_received are
  // still written to the interaction row above.
  const promiseRows = [
    ...(callResult.promises_made ?? []).map((text) => ({ direction: "made" as const, text })),
    ...(callResult.promises_received ?? []).map((text) => ({ direction: "received" as const, text })),
  ].map((p) => ({
    user_id: userId,
    interaction_id: interaction.id,
    company_id: input.company_id,
    contact_id: input.contact_id ?? null,
    direction: p.direction,
    text: p.text,
    status: "outstanding" as const,
  }));

  if (promiseRows.length > 0) {
    await supabase.from("promises").insert(promiseRows);
  }

  // ── Stage 3b: Relationship Agent (deterministic, not an LLM call) ─
  const allInteractions = [...(recentInteractions ?? [])];
  const daysSinceLastContact = allInteractions[0]?.occurred_at
    ? Math.floor((Date.now() - new Date(allInteractions[0].occurred_at).getTime()) / 86_400_000)
    : null;
  const recentCount = allInteractions.filter(
    (i) => i.occurred_at && Date.now() - new Date(i.occurred_at).getTime() < 30 * 86_400_000
  ).length;
  const interestLevels = [callResult.interest_level, ...allInteractions.map((i) => i.ai_interest_level).filter((v): v is number => v != null)];
  const avgInterest = interestLevels.length > 0 ? interestLevels.reduce((a, b) => a + b, 0) / interestLevels.length : null;
  const positiveOutcomes = ["connected", "interested", "meeting_scheduled"];
  const outcomesSeen = [callResult.outcome, ...allInteractions.map((i) => i.outcome).filter((v): v is NonNullable<typeof v> => v !== null)];
  const positiveRate = outcomesSeen.length > 0 ? outcomesSeen.filter((o) => positiveOutcomes.includes(o)).length / outcomesSeen.length : 0;

  const relationshipScore = calculateRelationshipScore({
    daysSinceLastContact,
    totalInteractions: allInteractions.length + 1,
    recentInteractionCount: recentCount + 1,
    avgInterestLevel: avgInterest,
    promiseKeepRate: null,
    positiveOutcomeRate: positiveRate,
  });

  // Section 18.5: never destroy historical relationship data. Fetch the
  // current score BEFORE overwriting it, write a history row capturing
  // the transition, then update the live column. The history row is
  // the durable record; companies/contacts.ai_relationship_score is
  // just "what the score is right now."
  const { data: prevCompany } = await supabase
    .from("companies")
    .select("ai_relationship_score")
    .eq("id", input.company_id)
    .maybeSingle();

  await supabase.from("relationship_score_history").insert({
    user_id: userId,
    company_id: input.company_id,
    contact_id: input.contact_id ?? null,
    interaction_id: interaction.id,
    score: relationshipScore,
    previous_score: prevCompany?.ai_relationship_score ?? null,
    communication_frequency: recentCount + 1,
    next_best_action: callResult.summary ?? null,
  });

  await supabase.from("companies").update({ ai_relationship_score: relationshipScore }).eq("id", input.company_id);
  if (input.contact_id) {
    await supabase.from("contacts").update({ ai_relationship_score: relationshipScore }).eq("id", input.contact_id);
  }
  stages.push({ stage: "relationship", status: "success", message: null });

  // ── Stage 3c: Email + Coaching, concurrently (both depend on 3a,
  // neither depends on the other) ──────────────────────────────────
  const emailPrompt = buildEmailGenerationPrompt({
    companyContext,
    contactContext,
    callSummary: callResult.summary,
    painPoints: callResult.pain_points,
    buyingSignals: callResult.buying_signals,
  });
  const coachingPrompt = buildCoachingPrompt({
    transcript: input.transcript,
    summary: input.summary ?? "",
    outcome: callResult.outcome,
  });

  const [emailAI, coachingAI] = await Promise.all([
    executeAgent({
      promptId: "email-generation",
      systemPrompt: emailPrompt.system,
      userMessage: emailPrompt.user,
      outputSchema: emailGenerationResultSchema,
      userId,
      refs: { companyId: input.company_id, contactId: input.contact_id ?? undefined, interactionId: interaction.id },
    }),
    executeAgent({
      promptId: "coaching",
      systemPrompt: coachingPrompt.system,
      userMessage: coachingPrompt.user,
      outputSchema: coachingResultSchema,
      userId,
      refs: { companyId: input.company_id, interactionId: interaction.id },
    }),
  ]);

  let emails: ProcessCallResult["emails"] = [];
  if (emailAI.data) {
    stages.push({ stage: "email", status: "success", message: null });
    const emailRows = emailAI.data.variants.map((v) => ({
      user_id: userId,
      interaction_id: interaction.id,
      company_id: input.company_id,
      contact_id: input.contact_id ?? null,
      variant: v.variant,
      subject: v.subject,
      body: v.body,
      is_sent: false,
    }));
    const { data: insertedEmails } = await supabase.from("emails").insert(emailRows).select("*");
    emails = insertedEmails ?? [];
  } else {
    stages.push({
      stage: "email",
      status: toFailureStageStatus(emailAI.audit.status),
      message: emailAI.audit.errorMessage,
    });
  }

  let coachingScores: ProcessCallResult["coachingScores"] = [];
  let coachingSummary: ProcessCallResult["coachingSummary"] = null;
  if (coachingAI.data) {
    stages.push({ stage: "coaching", status: "success", message: null });
    const scoreRows = coachingAI.data.scores.map((s) => ({
      user_id: userId,
      interaction_id: interaction.id,
      dimension: s.dimension,
      score: s.score,
      explanation: s.explanation,
      suggestion: s.suggestion,
    }));
    const { data: insertedScores } = await supabase.from("coaching_scores").insert(scoreRows).select("*");
    coachingScores = insertedScores ?? [];

    const { data: insertedSummary } = await supabase
      .from("coaching_summaries")
      .insert({
        user_id: userId,
        interaction_id: interaction.id,
        overall_score: coachingAI.data.overall_score,
        strengths: coachingAI.data.strengths ?? [],
        improvements: coachingAI.data.improvements ?? [],
        specific_coaching: coachingAI.data.specific_coaching,
        best_moment: coachingAI.data.best_moment,
        missed_opportunity: coachingAI.data.missed_opportunity,
      })
      .select("*")
      .single();
    coachingSummary = insertedSummary ?? null;
  } else {
    stages.push({
      stage: "coaching",
      status: toFailureStageStatus(coachingAI.audit.status),
      message: coachingAI.audit.errorMessage,
    });
  }

  const normalizedEmail = emailAI.data
    ? { ...emailAI.data, confidence: emailAI.data.confidence ?? 75 }
    : null;
  const normalizedCoaching = coachingAI.data
    ? {
        ...coachingAI.data,
        strengths: coachingAI.data.strengths ?? [],
        improvements: coachingAI.data.improvements ?? [],
        confidence: coachingAI.data.confidence ?? 75,
      }
    : null;

  return {
    interaction,
    actionItems,
    emails,
    coachingScores,
    coachingSummary,
    callProcessing: callResult,
    emailGeneration: normalizedEmail,
    coaching: normalizedCoaching,
    companyUpdatesProposal: (callResult.company_updates as Record<string, unknown> | undefined) ?? null,
    contactUpdatesProposal: contact ? ((callResult.contact_updates as Record<string, unknown> | undefined) ?? null) : null,
    stages,
    auditRequestIds,
  };
}

export class ProcessingError extends Error {
  constructor(
    public code: "NOT_FOUND" | "VALIDATION_ERROR" | "DATABASE_ERROR" | "UNAUTHORIZED",
    message: string
  ) {
    super(message);
    this.name = "ProcessingError";
  }
}

/** Maps an AIAuditRecord's status (which includes "pending"/"success")
 * to StageStatus's narrower failure-only union, used only on the branch
 * where callProcessingAI.data / emailAI.data / coachingAI.data was
 * null — i.e. status is never actually "success" here even though the
 * type allows it; "pending" shouldn't occur post-completion either, but
 * both map safely rather than being asserted away. */
function toFailureStageStatus(
  status: "pending" | "success" | "validation_error" | "api_error" | "timeout" | "rate_limited"
): "validation_error" | "api_error" | "timeout" | "rate_limited" {
  if (status === "pending" || status === "success") return "api_error";
  return status;
}
