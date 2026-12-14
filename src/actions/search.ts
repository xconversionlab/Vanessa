"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { universalSearchSchema, savedSearchSchema, savedSearchIdSchema } from "@/lib/validators/search";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { SearchResult, SavedSearch, GroupedSearchResults, SearchHistoryEntry } from "@/types/search";
import { SEARCH_RESULT_TYPE_LABELS, type SearchResultType } from "@/types/search";

/**
 * Universal Search & Command Center Server Actions (Module 12). Search
 * itself is pure Postgres full-text search over already-AI-scored data
 * (the extended `universal_search()` RPC, DL-026) — this file never
 * calls `executeAgent()`, so search stays useful even when AI services
 * are unavailable, per this delivery's explicit requirement.
 */

const MAX_SEARCH_HISTORY_PER_USER = 20;

export async function universalSearch(input: unknown): Promise<ActionResult<GroupedSearchResults[]>> {
  const parsed = universalSearchSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid search", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data, error } = await supabase.rpc("universal_search", {
    search_query: parsed.data.query,
    search_user_id: user.id,
    result_limit: parsed.data.limit,
  });

  if (error) {
    return fail("Search failed. Try again.", "DATABASE_ERROR");
  }

  const rawRows = data ?? [];
  const promiseIds = rawRows.filter((r) => r.result_type === "promise").map((r) => r.result_id);
  const followUpIds = rawRows.filter((r) => r.result_type === "follow_up").map((r) => r.result_id);
  const factChangeIds = rawRows.filter((r) => r.result_type === "fact_change").map((r) => r.result_id);

  const [promiseLinks, followUpLinks, factChangeLinks] = await Promise.all([
    promiseIds.length > 0
      ? supabase.from("promises").select("id, company_id, contact_id").in("id", promiseIds)
      : Promise.resolve({ data: [] as { id: string; company_id: string | null; contact_id: string | null }[] }),
    followUpIds.length > 0
      ? supabase.from("action_items").select("id, company_id, contact_id").in("id", followUpIds)
      : Promise.resolve({ data: [] as { id: string; company_id: string | null; contact_id: string | null }[] }),
    factChangeIds.length > 0
      ? supabase.from("fact_change_log").select("id, company_id, contact_id").in("id", factChangeIds)
      : Promise.resolve({ data: [] as { id: string; company_id: string | null; contact_id: string | null }[] }),
  ]);

  const promiseTarget = new Map(
    (promiseLinks.data ?? []).map((p) => [
      p.id,
      p.company_id ? `/relationships/${p.company_id}` : p.contact_id ? `/contacts/${p.contact_id}` : "/relationships",
    ])
  );
  const followUpTarget = new Map(
    (followUpLinks.data ?? []).map((a) => [
      a.id,
      a.company_id ? `/companies/${a.company_id}` : a.contact_id ? `/contacts/${a.contact_id}` : "/dashboard",
    ])
  );
  const factChangeTarget = new Map(
    (factChangeLinks.data ?? []).map((f) => [
      f.id,
      f.company_id ? `/relationships/${f.company_id}` : f.contact_id ? `/contacts/${f.contact_id}` : "/relationships",
    ])
  );

  const resolveResultHref = (type: string, id: string): string => {
    switch (type) {
      case "company":
        return `/companies/${id}`;
      case "contact":
        return `/contacts/${id}`;
      case "interaction":
      case "coaching":
        return `/coaching/${id}`;
      case "email":
        return "/emails";
      case "promise":
        return promiseTarget.get(id) ?? "/relationships";
      case "follow_up":
        return followUpTarget.get(id) ?? "/dashboard";
      case "fact_change":
        return factChangeTarget.get(id) ?? "/relationships";
      default:
        return "/dashboard";
    }
  };

  const results: SearchResult[] = rawRows.map((r) => ({
    resultType: r.result_type as SearchResultType,
    resultId: r.result_id,
    resultTitle: r.result_title,
    resultSubtitle: r.result_subtitle,
    resultSnippet: r.result_snippet,
    relevance: r.relevance,
    href: resolveResultHref(r.result_type, r.result_id),
  }));

  // Record search history (best-effort — never blocks the search
  // result itself if this write fails).
  try {
    await supabase.from("search_history").insert({
      user_id: user.id,
      query_text: parsed.data.query,
      result_count: results.length,
    });
    // Prune to the most recent N — application-level cap, not a DB
    // constraint (DL-026).
    const { data: history } = await supabase
      .from("search_history")
      .select("id")
      .eq("user_id", user.id)
      .order("executed_at", { ascending: false });
    if (history && history.length > MAX_SEARCH_HISTORY_PER_USER) {
      const staleIds = history.slice(MAX_SEARCH_HISTORY_PER_USER).map((h) => h.id);
      await supabase.from("search_history").delete().in("id", staleIds);
    }
  } catch {
    // Best-effort — search still succeeds even if history logging fails.
  }

  // Group by type, preserving relevance order within each group.
  const grouped = new Map<SearchResultType, SearchResult[]>();
  for (const r of results) {
    if (!grouped.has(r.resultType)) grouped.set(r.resultType, []);
    grouped.get(r.resultType)!.push(r);
  }

  const groups: GroupedSearchResults[] = Array.from(grouped.entries()).map(([type, groupResults]) => ({
    type,
    label: SEARCH_RESULT_TYPE_LABELS[type],
    results: groupResults,
  }));

  return ok(groups);
}

export async function getSearchHistory(): Promise<ActionResult<SearchHistoryEntry[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("search_history")
    .select("*")
    .eq("user_id", user.id)
    .order("executed_at", { ascending: false })
    .limit(MAX_SEARCH_HISTORY_PER_USER);

  if (error) {
    return fail("Couldn't load search history. Try again.", "DATABASE_ERROR");
  }
  return ok(data ?? []);
}

// ── Saved Searches ────────────────────────────────────────────────

export async function listSavedSearches(): Promise<ActionResult<SavedSearch[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("saved_searches")
    .select("*")
    .eq("user_id", user.id)
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    return fail("Couldn't load saved searches. Try again.", "DATABASE_ERROR");
  }
  return ok(data ?? []);
}

export async function createSavedSearch(input: unknown): Promise<ActionResult<SavedSearch>> {
  const parsed = savedSearchSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid input", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("saved_searches")
    .insert({
      user_id: user.id,
      name: parsed.data.name,
      query_text: parsed.data.queryText ?? null,
      filters: JSON.parse(JSON.stringify(parsed.data.filters)),
      is_pinned: parsed.data.isPinned,
    })
    .select("*")
    .single();

  if (error || !data) {
    return fail("Couldn't save the search. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/search");
  return ok(data);
}

export async function deleteSavedSearch(id: string): Promise<ActionResult<null>> {
  const parsedId = savedSearchIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid saved search id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { error } = await supabase.from("saved_searches").delete().eq("id", parsedId.data).eq("user_id", user.id);
  if (error) {
    return fail("Couldn't delete the saved search. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/search");
  return ok(null);
}

// ── Command Center ────────────────────────────────────────────────

export interface CommandCenterData {
  todaysPriorities: { companyId: string; companyName: string; reason: string }[];
  upcomingFollowUps: { id: string; title: string; companyName: string | null; dueDate: string | null }[];
  outstandingPromises: { id: string; text: string; companyName: string | null; direction: string; dueDate: string | null }[];
  newestResearch: { companyId: string; companyName: string; researchedAt: string }[];
  recentCoaching: { interactionId: string; companyName: string | null; overallScore: number; date: string }[];
  relationshipAlerts: { companyId: string; companyName: string; daysSinceLastUpdate: number }[];
  recentlyProcessedCalls: { interactionId: string; companyName: string | null; occurredAt: string }[];
  recentEmails: { id: string; subject: string | null; companyName: string | null; status: string }[];
}

/**
 * Command Center — the default landing page's data (Module 12,
 * DL-027). Entirely deterministic: every section is a direct query
 * against already-existing tables, zero `executeAgent()` calls.
 */
export async function getCommandCenterData(): Promise<ActionResult<CommandCenterData>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const todayStr = new Date().toISOString().slice(0, 10);
  const ninetyDaysAgo = new Date(Date.now() - 90 * 86_400_000).toISOString();

  const [
    { data: dueFollowUps, error: dueFollowUpsError },
    { data: outstandingPromisesRaw, error: outstandingPromisesRawError },
    { data: recentlyResearched, error: recentlyResearchedError },
    { data: recentCoachingRaw, error: recentCoachingRawError },
    { data: recentInteractions, error: recentInteractionsError },
    { data: recentEmailsRaw, error: recentEmailsRawError },
    { data: staleCompanies, error: staleCompaniesError },
  ] = await Promise.all([
    supabase
      .from("action_items")
      .select("id, title, due_date, company_id")
      .eq("user_id", user.id)
      .in("status", ["pending", "overdue"])
      .lte("due_date", todayStr)
      .order("due_date", { ascending: true })
      .limit(10),
    supabase
      .from("promises")
      .select("id, text, direction, company_id, due_date")
      .eq("user_id", user.id)
      .eq("status", "outstanding")
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("companies")
      .select("id, name, ai_last_researched_at")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .not("ai_last_researched_at", "is", null)
      .order("ai_last_researched_at", { ascending: false })
      .limit(5),
    supabase
      .from("coaching_summaries")
      .select("interaction_id, overall_score, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("interactions")
      .select("id, company_id, occurred_at")
      .eq("user_id", user.id)
      .order("occurred_at", { ascending: false })
      .limit(5),
    supabase
      .from("emails")
      .select("id, subject, status, company_id")
      .eq("user_id", user.id)
      .not("sent_at", "is", null)
      .order("sent_at", { ascending: false })
      .limit(5),
    supabase
      .from("companies")
      .select("id, name, updated_at")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .lt("updated_at", ninetyDaysAgo)
      .order("updated_at", { ascending: true })
      .limit(5),
  ]);

  if ([dueFollowUpsError, outstandingPromisesRawError, recentlyResearchedError, recentCoachingRawError, recentInteractionsError, recentEmailsRawError, staleCompaniesError].some(Boolean)) {
    return fail("Couldn't load sales priorities. Try again.", "DATABASE_ERROR");
  }

  // Batch-resolve company names for rows that only carry a company_id
  // (promises, coaching, interactions, emails, stale-relationship
  // check) — one query, not N (avoiding N+1, same discipline every
  // module since Module 3 has followed).
  const companyIds = Array.from(
    new Set(
      [
        ...(dueFollowUps ?? []).map((f) => f.company_id),
        ...(outstandingPromisesRaw ?? []).map((p) => p.company_id),
        ...(recentInteractions ?? []).map((i) => i.company_id),
        ...(recentEmailsRaw ?? []).map((e) => e.company_id),
      ].filter((id): id is string => !!id)
    )
  );
  const { data: companiesForNames } =
    companyIds.length > 0
      ? await supabase.from("companies").select("id, name").in("id", companyIds)
      : { data: [] as { id: string; name: string }[] };
  const nameById = new Map((companiesForNames ?? []).map((c) => [c.id, c.name]));

  const coachingCompanyByInteraction = new Map<string, string | null>();
  if (recentCoachingRaw && recentCoachingRaw.length > 0) {
    const interactionIds = recentCoachingRaw.map((c) => c.interaction_id);
    const { data: interactionsForCoaching } = await supabase
      .from("interactions")
      .select("id, company_id")
      .in("id", interactionIds);
    const companyIdByInteraction = new Map((interactionsForCoaching ?? []).map((i) => [i.id, i.company_id]));
    for (const c of recentCoachingRaw) {
      const compId = companyIdByInteraction.get(c.interaction_id);
      coachingCompanyByInteraction.set(c.interaction_id, compId ? (nameById.get(compId) ?? null) : null);
    }
    if (companyIdByInteraction.size > 0) {
      const coachingCompanyIds = Array.from(new Set(Array.from(companyIdByInteraction.values()).filter((v): v is string => !!v)));
      const missing = coachingCompanyIds.filter((id) => !nameById.has(id));
      if (missing.length > 0) {
        const { data: extra } = await supabase.from("companies").select("id, name").in("id", missing);
        for (const c of extra ?? []) nameById.set(c.id, c.name);
        for (const c of recentCoachingRaw) {
          const compId = companyIdByInteraction.get(c.interaction_id);
          coachingCompanyByInteraction.set(c.interaction_id, compId ? (nameById.get(compId) ?? null) : null);
        }
      }
    }
  }

  // "Today's priorities" — reuses Module 11's deterministic Priority
  // score concept at a lightweight grain (overdue follow-up OR
  // outstanding promise = a real, evidence-backed priority reason),
  // not a duplicate scoring system.
  const priorityCompanyIds = new Set<string>();
  const todaysPriorities: CommandCenterData["todaysPriorities"] = [];
  for (const item of dueFollowUps ?? []) {
    if (item.company_id && !priorityCompanyIds.has(item.company_id)) {
      priorityCompanyIds.add(item.company_id);
      todaysPriorities.push({
        companyId: item.company_id,
        companyName: nameById.get(item.company_id) ?? "Unknown",
        reason: `Follow-up due: ${item.title}`,
      });
    }
  }

  return ok({
    todaysPriorities: todaysPriorities.slice(0, 5),
    upcomingFollowUps: (dueFollowUps ?? []).map((f) => ({
      id: f.id,
      title: f.title,
      companyName: f.company_id ? (nameById.get(f.company_id) ?? null) : null,
      dueDate: f.due_date,
    })),
    outstandingPromises: (outstandingPromisesRaw ?? []).map((p) => ({
      id: p.id,
      text: p.text,
      companyName: p.company_id ? (nameById.get(p.company_id) ?? null) : null,
      direction: p.direction,
      dueDate: p.due_date,
    })),
    newestResearch: (recentlyResearched ?? []).map((c) => ({
      companyId: c.id,
      companyName: c.name,
      researchedAt: c.ai_last_researched_at!,
    })),
    recentCoaching: (recentCoachingRaw ?? []).map((c) => ({
      interactionId: c.interaction_id,
      companyName: coachingCompanyByInteraction.get(c.interaction_id) ?? null,
      overallScore: c.overall_score,
      date: c.created_at,
    })),
    relationshipAlerts: (staleCompanies ?? []).map((c) => ({
      companyId: c.id,
      companyName: c.name,
      daysSinceLastUpdate: Math.floor((Date.now() - new Date(c.updated_at).getTime()) / 86_400_000),
    })),
    recentlyProcessedCalls: (recentInteractions ?? []).map((i) => ({
      interactionId: i.id,
      companyName: i.company_id ? (nameById.get(i.company_id) ?? null) : null,
      occurredAt: i.occurred_at,
    })),
    recentEmails: (recentEmailsRaw ?? []).map((e) => ({
      id: e.id,
      subject: e.subject,
      companyName: e.company_id ? (nameById.get(e.company_id) ?? null) : null,
      status: e.status,
    })),
  });
}

// ── Action Center (completing the Follow-up Queue / Reminder Center) ─

const ACTION_ITEM_STATUSES = ["pending", "completed", "overdue", "cancelled"] as const;
const actionItemIdSchema = z.string().uuid("Invalid action item id");

/**
 * Marks a follow-up complete (final phase, DL-029) — action_items had
 * a status column (Module 2) with no UI ever transitioning it. This
 * is the completion of "Follow-up Queue"/"Reminder Center"/"Action
 * Center" (Phase 2's explicit list), not new architecture.
 */
export async function updateActionItemStatus(
  actionItemId: string,
  status: (typeof ACTION_ITEM_STATUSES)[number]
): Promise<ActionResult<null>> {
  if (!ACTION_ITEM_STATUSES.includes(status)) {
    return fail("Invalid status", "VALIDATION_ERROR");
  }
  const parsedId = actionItemIdSchema.safeParse(actionItemId);
  if (!parsedId.success) {
    return fail("Invalid action item id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const update: { status: (typeof ACTION_ITEM_STATUSES)[number]; completed_at?: string } = { status };
  if (status === "completed") update.completed_at = new Date().toISOString();

  const { error } = await supabase.from("action_items").update(update).eq("id", parsedId.data).eq("user_id", user.id);
  if (error) {
    return fail("Couldn't update the follow-up. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/dashboard");
  return ok(null);
}

/** Pipeline Summary (Phase 2) — company counts per lead stage. Pure
 * aggregation, zero AI, reuses the existing lead_stage column. */
export interface PipelineSummary {
  stage: string;
  count: number;
}

export async function getPipelineSummary(): Promise<ActionResult<PipelineSummary[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const stages = ["raw", "researched", "contacted", "engaged", "qualified",
    "proposal_sent", "negotiating", "won", "lost", "churned", "inactive"] as const;
  // Exact per-stage counts even when the workspace exceeds PostgREST's row cap.
  const results = await Promise.all(stages.map(async stage => {
    const { count, error } = await supabase.from("companies").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).eq("is_active", true).eq("lead_stage", stage);
    return { stage, count, error };
  }));
  if (results.some(r => r.error || r.count === null)) {
    return fail("Couldn't load pipeline summary. Try again.", "DATABASE_ERROR");
  }
  return ok(results.flatMap(r => r.count ? [{ stage: r.stage, count: r.count }] : []));
}
