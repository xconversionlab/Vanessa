"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { promiseIdSchema, companyIdSchema, promiseStatusSchema, relationshipSearchSchema } from "@/lib/validators/memory";
import { contactIdSchema } from "@/lib/validators/contact";
import {
  findLongestInactiveRelationships,
  findMostEngagedCompanies,
  findFrequentlyDelayedFollowUps,
  findMostCommonObjections,
  findFastestRespondingCompanies,
} from "@/lib/memory/insights";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import { FACT_FIELD_LABELS } from "@/types/memory";
import type {
  PromiseRecord,
  FactChange,
  RelationshipDashboardData,
  TimelineEvent,
  MemoryInsights,
} from "@/types/memory";

/**
 * Relationship Intelligence & Memory Engine Server Actions (Module 10).
 * Read-only against interactions/relationship_score_history (written
 * exclusively by Module 7's pipeline) — this module's only writes are
 * to promises.status (an explicit user action) and, additively, to
 * fact_change_log/promises from within Module 7's own approve actions
 * (see src/actions/process.ts, DL-021).
 *
 * IMPLEMENTATION NOTE: no embedded Supabase selects (DL-014's
 * established practice) — every multi-table read here is composed from
 * separate, fully-typed queries.
 */

export async function getRelationshipDashboard(
  companyId: string
): Promise<ActionResult<RelationshipDashboardData>> {
  const parsedId = companyIdSchema.safeParse(companyId);
  if (!parsedId.success) {
    return fail("Invalid company id", "VALIDATION_ERROR");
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
    .select("id, name, ai_relationship_score")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (companyError || !company) {
    return fail("Company not found", "NOT_FOUND");
  }

  const [
    { data: scoreHistory },
    { data: outstandingPromises },
    { count: outstandingFollowUpCount },
    { data: recentInteractions },
    { data: contacts },
  ] = await Promise.all([
    supabase
      .from("relationship_score_history")
      .select("*")
      .eq("user_id", user.id)
      .eq("company_id", parsedId.data)
      .order("created_at", { ascending: false })
      .limit(2),
    supabase
      .from("promises")
      .select("*")
      .eq("user_id", user.id)
      .eq("company_id", parsedId.data)
      .eq("status", "outstanding")
      .order("created_at", { ascending: false }),
    supabase
      .from("action_items")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("company_id", parsedId.data)
      .eq("status", "pending"),
    supabase
      .from("interactions")
      .select("occurred_at, ai_buying_signals, ai_objections")
      .eq("user_id", user.id)
      .eq("company_id", parsedId.data)
      .order("occurred_at", { ascending: false })
      .limit(10),
    supabase
      .from("contacts")
      .select("id, first_name, last_name, title, role")
      .eq("user_id", user.id)
      .eq("primary_company_id", parsedId.data),
  ]);

  const latest = scoreHistory?.[0] ?? null;
  const previous = scoreHistory?.[1] ?? null;

  let trend: RelationshipDashboardData["trend"] = "insufficient_data";
  if (latest && previous) {
    const diff = latest.score - previous.score;
    trend = diff > 3 ? "improving" : diff < -3 ? "declining" : "stable";
  }

  const lastInteractionAt = recentInteractions?.[0]?.occurred_at ?? null;
  const daysSinceLastInteraction = lastInteractionAt
    ? Math.floor((Date.now() - new Date(lastInteractionAt).getTime()) / 86_400_000)
    : null;

  const recentBuyingSignals = Array.from(
    new Set((recentInteractions ?? []).flatMap((i) => (i.ai_buying_signals as string[]) ?? []))
  ).slice(0, 10);
  const recentObjections = Array.from(
    new Set((recentInteractions ?? []).flatMap((i) => (i.ai_objections as string[]) ?? []))
  ).slice(0, 10);

  const decisionMakers = (contacts ?? [])
    .filter((c) => c.role === "owner" || c.role === "operations_manager")
    .map((c) => ({ contactId: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(" "), title: c.title }));

  return ok({
    companyId: company.id,
    companyName: company.name,
    currentScore: latest?.score ?? company.ai_relationship_score,
    previousScore: previous?.score ?? null,
    trend,
    communicationFrequency: latest?.communication_frequency ?? null,
    daysSinceLastInteraction,
    outstandingPromises: outstandingPromises ?? [],
    outstandingFollowUps: outstandingFollowUpCount ?? 0,
    recentBuyingSignals,
    recentObjections,
    decisionMakers,
    latestScoreExplanation: latest?.next_best_action ?? null,
  });
}

export async function getRelationshipTimeline(
  companyId: string,
  page: number = 1,
  pageSize: number = 25
): Promise<ActionResult<{ events: TimelineEvent[]; total: number }>> {
  const parsedId = companyIdSchema.safeParse(companyId);
  if (!parsedId.success) {
    return fail("Invalid company id", "VALIDATION_ERROR");
  }
  return buildTimeline({ companyId: parsedId.data }, page, pageSize);
}

export async function getContactTimeline(
  contactId: string,
  page: number = 1,
  pageSize: number = 25
): Promise<ActionResult<{ events: TimelineEvent[]; total: number }>> {
  const parsedId = contactIdSchema.safeParse(contactId);
  if (!parsedId.success) {
    return fail("Invalid contact id", "VALIDATION_ERROR");
  }
  return buildTimeline({ contactId: parsedId.data }, page, pageSize);
}

/** Shared timeline-merge logic (company- or contact-scoped) — one
 * implementation, not duplicated between getRelationshipTimeline and
 * getContactTimeline (Development-Guide.md's "prefer composition over
 * duplication"). */
async function buildTimeline(
  scope: { companyId: string } | { contactId: string },
  page: number,
  pageSize: number
): Promise<ActionResult<{ events: TimelineEvent[]; total: number }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const scopeColumn = "companyId" in scope ? "company_id" : "contact_id";
  const scopeValue = "companyId" in scope ? scope.companyId : scope.contactId;

  const [{ data: interactions }, { data: factChanges }, { data: scoreChanges }, { data: emails }, { data: coachingSummaries }] =
    await Promise.all([
      supabase
        .from("interactions")
        .select("id, channel, occurred_at, ai_summary, outcome")
        .eq("user_id", user.id)
        .eq(scopeColumn, scopeValue),
      supabase
        .from("fact_change_log")
        .select("*")
        .eq("user_id", user.id)
        .eq(scopeColumn, scopeValue),
      supabase
        .from("relationship_score_history")
        .select("*")
        .eq("user_id", user.id)
        .eq(scopeColumn, scopeValue),
      supabase
        .from("emails")
        .select("id, subject, sent_at, status")
        .eq("user_id", user.id)
        .eq(scopeColumn, scopeValue)
        .not("sent_at", "is", null),
      supabase
        .from("coaching_summaries")
        .select("interaction_id, overall_score, created_at")
        .eq("user_id", user.id),
    ]);

  const interactionIds = new Set((interactions ?? []).map((i) => i.id));
  const relevantCoaching = (coachingSummaries ?? []).filter((c) => interactionIds.has(c.interaction_id));

  const events: TimelineEvent[] = [
    ...(interactions ?? []).map((i) => ({
      id: `interaction-${i.id}`,
      type: "interaction" as const,
      occurredAt: i.occurred_at,
      title: `${i.channel} — ${i.outcome?.replace(/_/g, " ") ?? "logged"}`,
      summary: i.ai_summary,
      data: i,
    })),
    ...(factChanges ?? []).map((f) => ({
      id: `fact-${f.id}`,
      type: "fact_change" as const,
      occurredAt: f.changed_at,
      title: `${FACT_FIELD_LABELS[f.field_name] ?? f.field_name.replace(/_/g, " ")} changed`,
      summary: `${f.old_value ?? "(none)"} → ${f.new_value ?? "(none)"}`,
      data: f,
    })),
    ...(scoreChanges ?? []).map((s) => ({
      id: `score-${s.id}`,
      type: "score_change" as const,
      occurredAt: s.created_at,
      title: `Relationship score: ${s.score}${s.previous_score !== null ? ` (was ${s.previous_score})` : ""}`,
      summary: s.next_best_action,
      data: s,
    })),
    ...(emails ?? []).map((e) => ({
      id: `email-${e.id}`,
      type: "email" as const,
      occurredAt: e.sent_at!,
      title: `Email: ${e.subject ?? "(no subject)"}`,
      summary: `Status: ${e.status}`,
      data: e,
    })),
    ...relevantCoaching.map((c) => ({
      id: `coaching-${c.interaction_id}`,
      type: "coaching" as const,
      occurredAt: c.created_at,
      title: `Coaching completed — ${c.overall_score}/10`,
      summary: null,
      data: c,
    })),
  ].sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

  const total = events.length;
  const from = (page - 1) * pageSize;
  const paged = events.slice(from, from + pageSize);

  return ok({ events: paged, total });
}

export async function searchRelationshipMemory(
  filters: unknown = {}
): Promise<ActionResult<{ interactions: { id: string; companyId: string | null; companyName: string | null; occurredAt: string; summary: string | null }[]; total: number }>> {
  const parsed = relationshipSearchSchema.safeParse(filters);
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

  const f = parsed.data;

  let query = supabase.from("interactions").select("id, company_id, occurred_at, ai_summary", { count: "exact" }).eq("user_id", user.id);

  if (f.companyId) query = query.eq("company_id", f.companyId);
  if (f.contactId) query = query.eq("contact_id", f.contactId);
  if (f.dateFrom) query = query.gte("occurred_at", f.dateFrom);
  if (f.dateTo) query = query.lte("occurred_at", f.dateTo);
  if (f.search) {
    // Full-text search over the interactions.fts generated column
    // (Module 2) — reuses the existing index, no new search
    // infrastructure needed.
    query = query.textSearch("fts", f.search, { type: "websearch" });
  }

  const from = (f.page - 1) * f.pageSize;
  const to = from + f.pageSize - 1;
  query = query.order("occurred_at", { ascending: false }).range(from, to);

  const { data: interactions, error, count } = await query;
  if (error) {
    return fail("Couldn't search. Try again.", "DATABASE_ERROR");
  }

  const companyIds = Array.from(new Set((interactions ?? []).map((i) => i.company_id).filter((v): v is string => !!v)));
  const { data: companies } = companyIds.length > 0
    ? await supabase.from("companies").select("id, name").in("id", companyIds)
    : { data: [] as { id: string; name: string }[] };
  const companiesById = new Map((companies ?? []).map((c) => [c.id, c.name]));

  return ok({
    interactions: (interactions ?? []).map((i) => ({
      id: i.id,
      companyId: i.company_id,
      companyName: i.company_id ? (companiesById.get(i.company_id) ?? null) : null,
      occurredAt: i.occurred_at,
      summary: i.ai_summary,
    })),
    total: count ?? 0,
  });
}

// ── Promises ───────────────────────────────────────────────────────

export async function listPromises(
  companyId?: string,
  status?: string
): Promise<ActionResult<PromiseRecord[]>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  let query = supabase.from("promises").select("*").eq("user_id", user.id);
  if (companyId) query = query.eq("company_id", companyId);
  if (status) query = query.eq("status", status);

  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) {
    return fail("Couldn't load promises. Try again.", "DATABASE_ERROR");
  }
  return ok(data ?? []);
}

export async function updatePromiseStatus(
  promiseId: string,
  status: string
): Promise<ActionResult<PromiseRecord>> {
  const parsedId = promiseIdSchema.safeParse(promiseId);
  const parsedStatus = promiseStatusSchema.safeParse(status);
  if (!parsedId.success || !parsedStatus.success) {
    return fail("Invalid input", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { data, error } = await supabase
    .from("promises")
    .update({
      status: parsedStatus.data,
      fulfilled_at: parsedStatus.data === "fulfilled" ? new Date().toISOString() : null,
    })
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return fail("Couldn't update the promise. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/relationships");
  return ok(data);
}

export async function getFactHistory(companyId: string): Promise<ActionResult<FactChange[]>> {
  const parsedId = companyIdSchema.safeParse(companyId);
  if (!parsedId.success) {
    return fail("Invalid company id", "VALIDATION_ERROR");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const { data, error } = await supabase
    .from("fact_change_log")
    .select("*")
    .eq("user_id", user.id)
    .eq("company_id", parsedId.data)
    .order("changed_at", { ascending: false });

  if (error) {
    return fail("Couldn't load fact history. Try again.", "DATABASE_ERROR");
  }
  return ok(data ?? []);
}

// ── Insights ───────────────────────────────────────────────────────

export async function getMemoryInsights(): Promise<ActionResult<MemoryInsights>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  const [{ data: companies }, { data: interactions }, { data: pendingActionItems }] = await Promise.all([
    supabase.from("companies").select("id, name").eq("user_id", user.id).eq("is_active", true),
    supabase
      .from("interactions")
      .select("company_id, occurred_at, direction, ai_objections")
      .eq("user_id", user.id)
      .order("occurred_at", { ascending: true }),
    supabase
      .from("action_items")
      .select("company_id, due_date")
      .eq("user_id", user.id)
      .eq("status", "pending")
      .lt("due_date", new Date().toISOString().slice(0, 10)),
  ]);

  const companyNameById = new Map((companies ?? []).map((c) => [c.id, c.name]));

  const activityByCompany = new Map<string, { dates: string[]; last: string | null }>();
  const objectionsByCall: string[][] = [];
  const responseSamplesByCompany = new Map<string, number[]>();

  for (const c of companies ?? []) {
    activityByCompany.set(c.id, { dates: [], last: null });
  }

  for (const i of interactions ?? []) {
    if (!i.company_id) continue;
    const entry = activityByCompany.get(i.company_id);
    if (entry) {
      entry.dates.push(i.occurred_at);
      entry.last = i.occurred_at;
    }
    if (Array.isArray(i.ai_objections) && i.ai_objections.length > 0) {
      objectionsByCall.push(i.ai_objections as string[]);
    }
  }

  // Response time: days between an outbound touch and the next inbound
  // response, per company — grouped from the same chronologically-
  // sorted interactions list already fetched above.
  const byCompanyOrdered = new Map<string, typeof interactions>();
  for (const i of interactions ?? []) {
    if (!i.company_id) continue;
    if (!byCompanyOrdered.has(i.company_id)) byCompanyOrdered.set(i.company_id, []);
    byCompanyOrdered.get(i.company_id)!.push(i);
  }
  for (const [companyId, companyInteractions] of byCompanyOrdered) {
    const samples: number[] = [];
    for (let idx = 0; idx < companyInteractions!.length - 1; idx++) {
      const current = companyInteractions![idx]!;
      const next = companyInteractions![idx + 1]!;
      if (current.direction === "outbound" && next.direction === "inbound") {
        const days = (new Date(next.occurred_at).getTime() - new Date(current.occurred_at).getTime()) / 86_400_000;
        if (days >= 0) samples.push(days);
      }
    }
    if (samples.length > 0) responseSamplesByCompany.set(companyId, samples);
  }

  const overdueByCompany = new Map<string, number>();
  for (const item of pendingActionItems ?? []) {
    if (!item.company_id) continue;
    overdueByCompany.set(item.company_id, (overdueByCompany.get(item.company_id) ?? 0) + 1);
  }

  const activitySummaries = Array.from(activityByCompany.entries()).map(([companyId, { dates, last }]) => ({
    companyId,
    companyName: companyNameById.get(companyId) ?? "Unknown",
    interactionDates: dates,
    lastInteractionAt: last,
  }));

  return ok({
    frequentlyDelayedFollowUps: findFrequentlyDelayedFollowUps(
      Array.from(overdueByCompany.entries()).map(([companyId, overdueActionItems]) => ({
        companyId,
        companyName: companyNameById.get(companyId) ?? "Unknown",
        overdueActionItems,
      }))
    ),
    mostCommonObjections: findMostCommonObjections(objectionsByCall),
    fastestRespondingCompanies: findFastestRespondingCompanies(
      Array.from(responseSamplesByCompany.entries()).map(([companyId, responseDaysSamples]) => ({
        companyId,
        companyName: companyNameById.get(companyId) ?? "Unknown",
        responseDaysSamples,
      }))
    ),
    longestInactiveRelationships: findLongestInactiveRelationships(activitySummaries),
    mostEngagedCompanies: findMostEngagedCompanies(activitySummaries),
  });
}
