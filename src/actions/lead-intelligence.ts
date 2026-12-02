"use server";

import { revalidatePath } from "next/cache";
import type { createClient } from "@/lib/supabase/server";
import { getWorkspaceOwnerName, requireAuthenticatedUser } from "@/lib/auth/require-user";
import { companyIdSchema, leadSearchSchema } from "@/lib/validators/lead-intelligence";
import { contactIdSchema } from "@/lib/validators/contact";
import { executeAgent } from "@/lib/ai/agent";
import { buildLeadResearchPrompt } from "@/lib/ai/prompts/lead-research";
import { buildPreCallBriefPrompt } from "@/lib/ai/prompts/pre-call-brief";
import { leadResearchResultSchema } from "@/lib/ai/schemas/lead-research";
import { preCallBriefResultSchema } from "@/lib/ai/schemas/pre-call-brief";
import { buildCompanyContext, buildContactContext, buildInteractionsContext } from "@/lib/ai/context-builder";
import { getRelationshipDashboard } from "@/actions/memory";
import { computeLeadScore, computeUrgency, computePriority, countHiringSignals, type ScoreInputs } from "@/lib/lead-intelligence/scoring";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { Company } from "@/types/company";
import type { LeadResearchResult } from "@/lib/ai/schemas/lead-research";
import type { PreCallBriefResult } from "@/lib/ai/schemas/pre-call-brief";
import type { ScoredMetric } from "@/lib/lead-intelligence/scoring";

/**
 * Lead Intelligence & Pre-Call Brief Server Actions (Module 11).
 * Reuses the AI Core (executeAgent), the Universal Processing
 * Contract's approval workflow (proposed fact changes go through
 * approveCompanyUpdates unchanged — see researchCompany below), and
 * Module 10's Relationship Memory (getRelationshipDashboard) — no
 * duplicated AI or approval logic (DL-024).
 */

const RESEARCH_STALENESS_DAYS = 7;

export interface LeadIntelligenceSummary {
  company: Company;
  leadScore: ScoredMetric;
  urgency: ScoredMetric;
  priority: ScoredMetric;
}

/**
 * Batched score computation (Phase 3 hardening — replaces the
 * previous per-company `computeScoresForCompany` N+1 pattern, which
 * fired 4 queries per company: up to 200 queries for a 50-company
 * dashboard). This fires exactly 4 queries total, regardless of how
 * many companies are scored, then computes each company's scores from
 * the batched results in memory.
 */
async function computeScoresForCompanies(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  companies: Company[]
): Promise<Map<string, { leadScore: ScoredMetric; urgency: ScoredMetric; priority: ScoredMetric }>> {
  const companyIds = companies.map((c) => c.id);
  if (companyIds.length === 0) return new Map();

  const ninetyDaysAgo = new Date(Date.now() - 90 * 86_400_000).toISOString();

  const [{ data: allInteractions }, { data: allOutstandingPromises }, { data: allPendingFollowUps }, { data: recentInteractions }] =
    await Promise.all([
      supabase
        .from("interactions")
        .select("company_id, occurred_at")
        .eq("user_id", userId)
        .in("company_id", companyIds)
        .order("occurred_at", { ascending: false }),
      supabase.from("promises").select("company_id").eq("user_id", userId).in("company_id", companyIds).eq("status", "outstanding"),
      supabase.from("action_items").select("company_id").eq("user_id", userId).in("company_id", companyIds).eq("status", "pending"),
      supabase
        .from("interactions")
        .select("company_id, ai_buying_signals")
        .eq("user_id", userId)
        .in("company_id", companyIds)
        .gte("occurred_at", ninetyDaysAgo),
    ]);

  // Last interaction per company — first occurrence wins since
  // allInteractions is already ordered by occurred_at descending.
  const lastInteractionByCompany = new Map<string, string>();
  for (const i of allInteractions ?? []) {
    if (i.company_id && !lastInteractionByCompany.has(i.company_id)) {
      lastInteractionByCompany.set(i.company_id, i.occurred_at);
    }
  }

  const promiseCountByCompany = new Map<string, number>();
  for (const p of allOutstandingPromises ?? []) {
    if (!p.company_id) continue;
    promiseCountByCompany.set(p.company_id, (promiseCountByCompany.get(p.company_id) ?? 0) + 1);
  }

  const followUpCountByCompany = new Map<string, number>();
  for (const f of allPendingFollowUps ?? []) {
    if (!f.company_id) continue;
    followUpCountByCompany.set(f.company_id, (followUpCountByCompany.get(f.company_id) ?? 0) + 1);
  }

  const signalsByCompany = new Map<string, { ai_buying_signals: unknown }[]>();
  for (const i of recentInteractions ?? []) {
    if (!i.company_id) continue;
    if (!signalsByCompany.has(i.company_id)) signalsByCompany.set(i.company_id, []);
    signalsByCompany.get(i.company_id)!.push(i);
  }

  const results = new Map<string, { leadScore: ScoredMetric; urgency: ScoredMetric; priority: ScoredMetric }>();
  for (const company of companies) {
    const lastInteractionAt = lastInteractionByCompany.get(company.id);
    const daysSinceLastInteraction = lastInteractionAt
      ? Math.floor((Date.now() - new Date(lastInteractionAt).getTime()) / 86_400_000)
      : null;

    const inputs: ScoreInputs = {
      opportunityScore: company.ai_opportunity_score,
      relationshipScore: company.ai_relationship_score,
      daysSinceLastInteraction,
      outstandingPromiseCount: promiseCountByCompany.get(company.id) ?? 0,
      outstandingFollowUpCount: followUpCountByCompany.get(company.id) ?? 0,
      recentHiringSignalCount: countHiringSignals(signalsByCompany.get(company.id) ?? []),
    };

    const leadScore = computeLeadScore(inputs);
    const urgency = computeUrgency(inputs);
    const priority = computePriority(leadScore, urgency, inputs);
    results.set(company.id, { leadScore, urgency, priority });
  }

  return results;
}

export async function getLeadIntelligenceDashboard(): Promise<ActionResult<LeadIntelligenceSummary[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data: companies, error } = await supabase
    .from("companies")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error) {
    return fail("Couldn't load companies. Try again.", "DATABASE_ERROR");
  }

  const scoresByCompany = await computeScoresForCompanies(supabase, user.id, companies ?? []);
  const summaries = (companies ?? []).map((company) => ({
    company,
    ...scoresByCompany.get(company.id)!,
  }));

  summaries.sort((a, b) => b.priority.score - a.priority.score);

  return ok(summaries);
}

export async function searchLeads(filters: unknown = {}): Promise<ActionResult<{ companies: Company[]; total: number }>> {
  const parsed = leadSearchSchema.safeParse(filters);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid filters", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const f = parsed.data;
  let query = supabase.from("companies").select("*", { count: "exact" }).eq("user_id", user.id).eq("is_active", true);

  if (f.dotNumber) query = query.eq("dot_number", f.dotNumber.trim());
  if (f.phone) query = query.eq("phone", f.phone.trim());
  if (f.state) query = query.eq("state", f.state.trim());
  if (f.search) {
    query = query.textSearch("fts", f.search, { type: "websearch" });
  }

  const from = (f.page - 1) * f.pageSize;
  const to = from + f.pageSize - 1;
  query = query.order("updated_at", { ascending: false }).range(from, to);

  const { data, error, count } = await query;
  if (error) {
    return fail("Couldn't search. Try again.", "DATABASE_ERROR");
  }

  // Priority filter applies post-fetch (it's a derived metric, not a
  // stored column) — acceptable at Phase 1 scale, same trade-off
  // pattern as Module 9's dimension filter.
  let companies = data ?? [];
  if (f.priority) {
    const scoresByCompany = await computeScoresForCompanies(supabase, user.id, companies);
    companies = companies.filter((c) => scoresByCompany.get(c.id)?.priority.label === f.priority);
  }

  return ok({ companies, total: count ?? companies.length });
}

// ── Lead Research ─────────────────────────────────────────────────

export async function researchCompany(
  companyId: string,
  forceRefresh: boolean = false
): Promise<ActionResult<LeadResearchResult>> {
  const parsedId = companyIdSchema.safeParse(companyId);
  if (!parsedId.success) {
    return fail("Invalid company id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select("*")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (companyError || !company) {
    return fail("Company not found", "NOT_FOUND");
  }

  // Caching (this delivery's explicit requirement): skip the AI call
  // entirely if research is fresh enough, unless the caller explicitly
  // asks to force a refresh. Avoids redundant API calls/cost for a
  // company researched a day ago.
  if (!forceRefresh && company.ai_last_researched_at) {
    const ageMs = Date.now() - new Date(company.ai_last_researched_at).getTime();
    const ageDays = ageMs / 86_400_000;
    if (ageDays < RESEARCH_STALENESS_DAYS && company.ai_research_data) {
      const cached = leadResearchResultSchema.safeParse(company.ai_research_data);
      if (cached.success) {
        return ok(cached.data);
      }
      // Cached data doesn't match the current schema shape (e.g. an
      // older prompt version) — fall through and re-research rather
      // than returning something that failed validation.
    }
  }

  const existingSummary = (company.ai_research_data as { research_summary?: string } | null)?.research_summary ?? null;

  const prompt = buildLeadResearchPrompt({
    companyContext: buildCompanyContext(company),
    existingResearchSummary: existingSummary,
  });

  const result = await executeAgent({
    promptId: "lead-research",
    systemPrompt: prompt.system,
    userMessage: prompt.user,
    outputSchema: leadResearchResultSchema,
    userId: user.id,
    refs: { companyId: parsedId.data },
  });

  if (!result.data) {
    return fail(result.audit.errorMessage ?? "Research failed. Try again.", "AI_ERROR");
  }

  // Re-parse through the same schema: result.data already passed
  // validation at runtime inside executeAgent — this only sharpens the
  // TYPE. ExecuteAgentParams<T>'s `outputSchema: ZodType<T>` (Module 6,
  // frozen) infers .default() fields as optional rather than
  // required-with-default, a known TS+Zod generic-inference imprecision
  // that doesn't affect runtime correctness but does produce a looser
  // type than the schema's real output shape. Re-parsing (not a type
  // assertion) gets the precise type without touching the AI Core.
  const research = leadResearchResultSchema.parse(result.data);

  // AI-owned inference columns update directly (Section 3's Facts vs
  // AI separation — same as ai_relationship_score already does).
  await supabase
    .from("companies")
    .update({
      ai_research_data: JSON.parse(JSON.stringify(research)),
      ai_last_researched_at: new Date().toISOString(),
      ai_opportunity_score: research.opportunity_score,
      ai_recruitment_score: research.recruitment_likelihood,
      ai_suggested_opener: research.suggested_opener,
      ai_likely_objections: research.likely_objections,
      ai_confidence: research.confidence,
      ai_summary: research.research_summary,
    })
    .eq("id", parsedId.data);

  // Proposed FACT changes (fleet_size, owner_name) do NOT write
  // directly — they go through the existing DL-001 approval workflow,
  // completely unchanged: a lightweight 'note'-channel interaction
  // carries the proposal, and approveCompanyUpdates (Module 7) applies
  // it exactly as it already does for call-processing proposals.
  const proposedFactChanges: Record<string, unknown> = {};
  if (research.fleet_size !== null) proposedFactChanges.fleet_size = research.fleet_size;
  if (research.owner_name !== null) proposedFactChanges.owner_name = research.owner_name;

  if (Object.keys(proposedFactChanges).length > 0) {
    await supabase.from("interactions").insert({
      user_id: user.id,
      company_id: parsedId.data,
      channel: "note",
      direction: "outbound",
      ai_summary: `Lead research: ${research.research_summary}`,
      ai_company_updates: JSON.parse(JSON.stringify(proposedFactChanges)),
      source: "ai_research",
    });
  }

  revalidatePath(`/companies/${parsedId.data}`);
  revalidatePath("/leads");
  return ok(research);
}

// ── Pre-Call Brief ─────────────────────────────────────────────────

export async function getPreCallBrief(
  companyId: string,
  contactId?: string | null
): Promise<ActionResult<PreCallBriefResult>> {
  const parsedCompanyId = companyIdSchema.safeParse(companyId);
  if (!parsedCompanyId.success) {
    return fail("Invalid company id", "VALIDATION_ERROR");
  }
  if (contactId) {
    const parsedContactId = contactIdSchema.safeParse(contactId);
    if (!parsedContactId.success) {
      return fail("Invalid contact id", "VALIDATION_ERROR");
    }
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data: company, error: companyError } = await supabase
    .from("companies")
    .select("*")
    .eq("id", parsedCompanyId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (companyError || !company) {
    return fail("Company not found", "NOT_FOUND");
  }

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

  const { data: recentInteractions } = await supabase
    .from("interactions")
    .select("channel, direction, occurred_at, outcome, ai_summary, ai_crm_notes, ai_pain_points, ai_buying_signals, ai_objections, ai_promises_made, ai_promises_received, ai_interest_level")
    .eq("user_id", user.id)
    .eq("company_id", parsedCompanyId.data)
    .order("occurred_at", { ascending: false })
    .limit(10);

  // Reuse Module 10's Relationship Memory — not duplicated here.
  const dashboardResult = await getRelationshipDashboard(parsedCompanyId.data);
  const memoryContext = dashboardResult.success
    ? `<outstanding_promises>${dashboardResult.data.outstandingPromises.map((p) => `${p.direction}: ${p.text}`).join("; ") || "None"}</outstanding_promises>
<outstanding_follow_ups>${dashboardResult.data.outstandingFollowUps}</outstanding_follow_ups>
<relationship_score>${dashboardResult.data.currentScore ?? "unknown"}</relationship_score>
<relationship_trend>${dashboardResult.data.trend}</relationship_trend>
<days_since_last_contact>${dashboardResult.data.daysSinceLastInteraction ?? "unknown"}</days_since_last_contact>`
    : "<memory>No relationship memory available yet</memory>";

  const ownerName = getWorkspaceOwnerName(user);

  const prompt = buildPreCallBriefPrompt({
    companyContext: buildCompanyContext(company),
    contactContext: contact ? buildContactContext(contact) : "<contact>None linked</contact>",
    interactionsContext: buildInteractionsContext(recentInteractions ?? []),
    memoryContext,
    ownerName,
  });

  const result = await executeAgent({
    promptId: "pre-call-brief",
    systemPrompt: prompt.system,
    userMessage: prompt.user,
    outputSchema: preCallBriefResultSchema,
    userId: user.id,
    refs: { companyId: parsedCompanyId.data, contactId: contactId ?? undefined },
  });

  if (!result.data) {
    return fail(result.audit.errorMessage ?? "Couldn't generate the brief. Try again.", "AI_ERROR");
  }

  // Same re-parse fix as researchCompany above — sharpens the type
  // without touching the frozen AI Core.
  const brief = preCallBriefResultSchema.parse(result.data);

  // Deliberately not cached (DL-024) — always fresh, since a brief is
  // most valuable maximally current right before a call.
  return ok(brief);
}
