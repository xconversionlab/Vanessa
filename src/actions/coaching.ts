"use server";

import { revalidatePath } from "next/cache";
import type { createClient } from "@/lib/supabase/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import {
  coachingGoalSchema,
  coachingSearchSchema,
  coachingGoalIdSchema,
  interactionIdSchema,
} from "@/lib/validators/coaching";
import { computePersonalImprovement, buildTrendPoints, computeTrendDirection, computePeriodProgress } from "@/lib/coaching/trends";
import { detectPatterns } from "@/lib/coaching/patterns";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type {
  CoachingReport,
  CoachingGoal,
  CoachingGoalUpdate,
  CoachingDashboardStats,
  PersonalImprovement,
  PeriodProgress,
} from "@/types/coaching";

/**
 * Coaching Server Actions (Module 9). Reads only —
 * coaching_scores/coaching_summaries are written exclusively by the
 * Universal Processing pipeline's Stage 3c (Module 7), never by this
 * file (DL-019: this module reuses the AI Core's output, never
 * duplicates or re-derives it). The one write path here is
 * coaching_goals, which has nothing to do with AI scoring at all.
 */

/**
 * IMPLEMENTATION NOTE — no embedded (`.select("*, interactions(...)")`)
 * queries in this file, matching the established pattern from
 * `src/actions/contacts.ts`/`match-company.ts` (DL-014): our
 * hand-generated `database.ts` carries empty `Relationships: []`
 * (Module 2's introspection-based generator doesn't extract FK
 * relationship metadata), so Supabase's embedded-select type inference
 * resolves to `SelectQueryError` rather than the real joined shape —
 * confirmed directly with a throwaway probe file during this module's
 * build, not assumed. Composed from separate, fully-typed queries
 * instead.
 */
async function fetchReports(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  interactionIds?: string[]
): Promise<CoachingReport[]> {
  let summaryQuery = supabase
    .from("coaching_summaries")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  summaryQuery = interactionIds && interactionIds.length > 0
    ? summaryQuery.in("interaction_id", interactionIds)
    : summaryQuery.limit(50);

  const { data: summaries, error } = await summaryQuery;
  if (error || !summaries || summaries.length === 0) return [];

  const ids = summaries.map((s) => s.interaction_id);

  const [{ data: interactions }, { data: allScores }] = await Promise.all([
    supabase.from("interactions").select("id, company_id, contact_id, occurred_at, outcome").in("id", ids),
    supabase.from("coaching_scores").select("*").eq("user_id", userId).in("interaction_id", ids),
  ]);

  const interactionsById = new Map((interactions ?? []).map((i) => [i.id, i]));

  const companyIds = Array.from(new Set((interactions ?? []).map((i) => i.company_id).filter((v): v is string => !!v)));
  const contactIds = Array.from(new Set((interactions ?? []).map((i) => i.contact_id).filter((v): v is string => !!v)));

  const [{ data: companies }, { data: contacts }] = await Promise.all([
    companyIds.length > 0
      ? supabase.from("companies").select("id, name").in("id", companyIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    contactIds.length > 0
      ? supabase.from("contacts").select("id, first_name, last_name").in("id", contactIds)
      : Promise.resolve({ data: [] as { id: string; first_name: string; last_name: string | null }[] }),
  ]);

  const companiesById = new Map((companies ?? []).map((c) => [c.id, c]));
  const contactsById = new Map((contacts ?? []).map((c) => [c.id, c]));

  const scoresByInteraction = new Map<string, typeof allScores>();
  for (const s of allScores ?? []) {
    if (!scoresByInteraction.has(s.interaction_id)) scoresByInteraction.set(s.interaction_id, []);
    scoresByInteraction.get(s.interaction_id)!.push(s);
  }

  return summaries.map((s) => {
    const interaction = interactionsById.get(s.interaction_id);
    const company = interaction?.company_id ? companiesById.get(interaction.company_id) : null;
    const contact = interaction?.contact_id ? contactsById.get(interaction.contact_id) : null;

    return {
      interactionId: s.interaction_id,
      companyId: interaction?.company_id ?? null,
      companyName: company?.name ?? null,
      contactId: interaction?.contact_id ?? null,
      contactName: contact ? [contact.first_name, contact.last_name].filter(Boolean).join(" ") : null,
      occurredAt: interaction?.occurred_at ?? s.created_at,
      outcome: interaction?.outcome ?? null,
      summary: s,
      scores: (scoresByInteraction.get(s.interaction_id) ?? []).sort((a, b) => a.dimension.localeCompare(b.dimension)),
    };
  });
}

export async function getCoachingDashboard(): Promise<ActionResult<CoachingDashboardStats>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const reports = await fetchReports(supabase, user.id);
  const totalCallsCoached = reports.length;

  const trendPoints = buildTrendPoints(reports.map((r) => ({
    interactionId: r.interactionId,
    occurredAt: r.occurredAt,
    summary: r.summary,
    scores: r.scores,
  })));

  const avgOverallScore =
    trendPoints.length > 0
      ? Math.round((trendPoints.reduce((s, p) => s + p.overallScore, 0) / trendPoints.length) * 10) / 10
      : null;
  const latestOverallScore = trendPoints.length > 0 ? trendPoints[trendPoints.length - 1]!.overallScore : null;
  const trendDirection = computeTrendDirection(trendPoints);

  const patterns = detectPatterns(reports.map((r) => ({ interactionId: r.interactionId, occurredAt: r.occurredAt, scores: r.scores })));
  const strengths = patterns.filter((p) => p.kind === "strength");
  const weaknesses = patterns.filter((p) => p.kind === "weakness");

  const { data: goals } = await supabase
    .from("coaching_goals")
    .select("*")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at", { ascending: false });

  return ok({
    totalCallsCoached,
    avgOverallScore,
    latestOverallScore,
    trendDirection,
    strengths,
    weaknesses,
    activeGoals: goals ?? [],
    recentReports: reports.slice(0, 5),
  });
}

export async function getCoachingHistory(
  filters: unknown = {}
): Promise<ActionResult<{ reports: CoachingReport[]; total: number }>> {
  const parsed = coachingSearchSchema.safeParse(filters);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid filters", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const f = parsed.data;

  // Company/contact/outcome/date filters apply to `interactions`, not
  // `coaching_summaries` — resolve matching interaction IDs first (no
  // embedded select, see fetchReports' implementation note above),
  // then filter summaries by that ID set alongside summaries' own
  // score-range filters.
  let interactionFilterNeeded = Boolean(f.companyId || f.contactId || f.outcome || f.dateFrom || f.dateTo);
  let allowedInteractionIds: string[] | null = null;

  if (interactionFilterNeeded) {
    let interactionQuery = supabase.from("interactions").select("id").eq("user_id", user.id);
    if (f.companyId) interactionQuery = interactionQuery.eq("company_id", f.companyId);
    if (f.contactId) interactionQuery = interactionQuery.eq("contact_id", f.contactId);
    if (f.outcome) interactionQuery = interactionQuery.eq("outcome", f.outcome);
    if (f.dateFrom) interactionQuery = interactionQuery.gte("occurred_at", f.dateFrom);
    if (f.dateTo) interactionQuery = interactionQuery.lte("occurred_at", f.dateTo);

    const { data: matchingInteractions } = await interactionQuery;
    allowedInteractionIds = (matchingInteractions ?? []).map((i) => i.id);
    if (allowedInteractionIds.length === 0) {
      return ok({ reports: [], total: 0 });
    }
  }

  let query = supabase
    .from("coaching_summaries")
    .select("interaction_id", { count: "exact" })
    .eq("user_id", user.id);

  if (allowedInteractionIds) query = query.in("interaction_id", allowedInteractionIds);
  if (f.minScore) query = query.gte("overall_score", f.minScore);
  if (f.maxScore) query = query.lte("overall_score", f.maxScore);
  if (f.search) {
    const safe = f.search.replace(/[.,()]/g, "");
    query = query.or(`specific_coaching.ilike.%${safe}%,best_moment.ilike.%${safe}%`);
  }

  const from = (f.page - 1) * f.pageSize;
  const to = from + f.pageSize - 1;
  query = query.order("created_at", { ascending: false }).range(from, to);

  const { data: summaries, error, count } = await query;
  if (error) {
    return fail("Couldn't load coaching history. Try again.", "DATABASE_ERROR");
  }

  const ids = (summaries ?? []).map((s) => s.interaction_id);
  const reports = await fetchReports(supabase, user.id, ids);

  // If a dimension filter was applied, narrow to reports containing a
  // score for that dimension (dimension filtering happens post-fetch
  // since it's a filter on the child coaching_scores rows, not summaries).
  const filtered = f.dimension
    ? reports.filter((r) => r.scores.some((s) => s.dimension === f.dimension))
    : reports;

  // Re-order to match the summaries query's ordering (fetchReports'
  // batched-by-ids query doesn't preserve order).
  const orderMap = new Map(ids.map((id, i) => [id, i]));
  filtered.sort((a, b) => (orderMap.get(a.interactionId) ?? 0) - (orderMap.get(b.interactionId) ?? 0));

  return ok({ reports: filtered, total: count ?? filtered.length });
}

export async function getCoachingDetail(
  interactionId: string
): Promise<ActionResult<{ report: CoachingReport; improvement: PersonalImprovement | null }>> {
  const parsedId = interactionIdSchema.safeParse(interactionId);
  if (!parsedId.success) {
    return fail("Invalid interaction id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const reports = await fetchReports(supabase, user.id, [parsedId.data]);
  const report = reports[0];
  if (!report) {
    return fail("Coaching report not found", "NOT_FOUND");
  }

  // Find the previous call for the same company (or overall, if none)
  // to compute personal improvement against. No embedded select — find
  // the previous interaction directly, then look up its coaching
  // summary by interaction_id (same pattern as fetchReports above).
  let previousInteractionQuery = supabase
    .from("interactions")
    .select("id")
    .eq("user_id", user.id)
    .lt("occurred_at", report.occurredAt)
    .order("occurred_at", { ascending: false })
    .limit(1);

  if (report.companyId) {
    previousInteractionQuery = previousInteractionQuery.eq("company_id", report.companyId);
  }

  const { data: previousInteractionRows } = await previousInteractionQuery;
  let improvement: PersonalImprovement | null = null;

  if (previousInteractionRows && previousInteractionRows.length > 0) {
    const previousInteractionId = previousInteractionRows[0]!.id;
    const { data: previousSummary } = await supabase
      .from("coaching_summaries")
      .select("interaction_id")
      .eq("user_id", user.id)
      .eq("interaction_id", previousInteractionId)
      .maybeSingle();

    if (previousSummary) {
      const { data: previousScores } = await supabase
        .from("coaching_scores")
        .select("*")
        .eq("user_id", user.id)
        .eq("interaction_id", previousInteractionId);
      improvement = computePersonalImprovement(report.scores, previousScores ?? []);
    } else {
      improvement = computePersonalImprovement(report.scores, null);
    }
  } else {
    improvement = computePersonalImprovement(report.scores, null);
  }

  return ok({ report, improvement });
}

export async function getCoachingProgress(
  granularity: "week" | "month"
): Promise<ActionResult<PeriodProgress[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const reports = await fetchReports(supabase, user.id);
  const trendPoints = buildTrendPoints(reports.map((r) => ({
    interactionId: r.interactionId,
    occurredAt: r.occurredAt,
    summary: r.summary,
    scores: r.scores,
  })));

  return ok(computePeriodProgress(trendPoints, granularity));
}

// ── Goals ──────────────────────────────────────────────────────────

export async function listCoachingGoals(): Promise<ActionResult<CoachingGoal[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("coaching_goals")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return fail("Couldn't load goals. Try again.", "DATABASE_ERROR");
  }
  return ok(data ?? []);
}

export async function createCoachingGoal(input: unknown): Promise<ActionResult<CoachingGoal>> {
  const parsed = coachingGoalSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid input", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data: goal, error } = await supabase
    .from("coaching_goals")
    .insert({
      user_id: user.id,
      dimension: parsed.data.dimension ?? null,
      target_score: parsed.data.target_score,
      target_date: parsed.data.target_date ?? null,
      note: parsed.data.note ?? null,
    })
    .select("*")
    .single();

  if (error || !goal) {
    return fail("Couldn't create the goal. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/coaching");
  return ok(goal);
}

export async function updateCoachingGoalStatus(
  goalId: string,
  status: "active" | "achieved" | "abandoned",
  achievedScore?: number
): Promise<ActionResult<CoachingGoal>> {
  const parsedId = coachingGoalIdSchema.safeParse(goalId);
  if (!parsedId.success) {
    return fail("Invalid goal id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const update: CoachingGoalUpdate = { status };
  if (status === "achieved") {
    update.achieved_at = new Date().toISOString();
    if (achievedScore) update.achieved_score = achievedScore;
  }

  const { data: goal, error } = await supabase
    .from("coaching_goals")
    .update(update)
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error || !goal) {
    return fail("Couldn't update the goal. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/coaching");
  return ok(goal);
}
