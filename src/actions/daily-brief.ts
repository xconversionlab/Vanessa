"use server";

import { revalidatePath } from "next/cache";
import type { createClient } from "@/lib/supabase/server";
import { getWorkspaceOwnerName, requireAuthenticatedUser } from "@/lib/auth/require-user";
import { executeAgent } from "@/lib/ai/agent";
import { buildDailyBriefPrompt } from "@/lib/ai/prompts/daily-brief";
import { dailyBriefResultSchema, type DailyBriefResult } from "@/lib/ai/schemas/daily-brief";
import { getCommandCenterData } from "@/actions/search";
import { getLeadIntelligenceDashboard } from "@/actions/lead-intelligence";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { Database } from "@/types/database";

export type DailyBrief = Database["public"]["Tables"]["daily_briefs"]["Row"];

/**
 * Sales Manager Agent — Daily Brief (final phase, DL-029; Module 13's
 * remaining scope per DL-027). Reuses Command Center and Lead
 * Intelligence's already-computed data as prompt context — no
 * duplicate queries, no new business logic, one AI call via the
 * existing executeAgent().
 */

function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function getTodaysBrief(): Promise<ActionResult<DailyBrief | null>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("daily_briefs")
    .select("*")
    .eq("user_id", user.id)
    .eq("brief_date", todayDateString())
    .maybeSingle();

  if (error) {
    return fail("Couldn't load today's brief. Try again.", "DATABASE_ERROR");
  }
  return ok(data);
}

export async function generateDailyBrief(): Promise<ActionResult<DailyBrief>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  // Reuse Command Center + Lead Intelligence — not duplicated queries.
  const [commandCenterResult, leadsResult, statsData] = await Promise.all([
    getCommandCenterData(),
    getLeadIntelligenceDashboard(),
    gatherStats(supabase, user.id),
  ]);

  if (!commandCenterResult.success) {
    return fail(commandCenterResult.error, commandCenterResult.code);
  }
  if (!leadsResult.success) {
    return fail(leadsResult.error, leadsResult.code);
  }

  const cc = commandCenterResult.data;
  const hotLeads = leadsResult.data.filter((l) => l.priority.label === "high").slice(0, 5);

  const commandCenterContext = `Today's priorities: ${
    cc.todaysPriorities.map((p) => `${p.companyName} (${p.reason})`).join("; ") || "none"
  }
Upcoming follow-ups: ${
    cc.upcomingFollowUps.map((f) => `${f.title} — ${f.companyName ?? "unknown"}${f.dueDate ? `, due ${f.dueDate}` : ""} (id: ${f.id})`).join("; ") || "none"
  }
Outstanding promises: ${cc.outstandingPromises.map((p) => `${p.text} — ${p.companyName ?? "unknown"}`).join("; ") || "none"}
Company records not updated recently: ${
    cc.relationshipAlerts.map((r) => `${r.companyName} (${r.daysSinceLastUpdate} days)`).join("; ") || "none"
  }
Recently processed calls: ${cc.recentlyProcessedCalls.length}
Recent coaching: ${cc.recentCoaching.map((c) => `${c.companyName ?? "unknown"} scored ${c.overallScore}/10`).join("; ") || "none"}`;

  const hotLeadsContext =
    hotLeads.map((l) => `${l.company.name} (id: ${l.company.id}) — priority ${l.priority.score}, ${l.priority.explanation}`).join("\n") || "none";

  const statsContext = JSON.stringify(statsData);

  const prompt = buildDailyBriefPrompt({
    ownerName: getWorkspaceOwnerName(user),
    commandCenterContext,
    hotLeadsContext,
    statsContext,
  });

  const result = await executeAgent({
    promptId: "daily-brief",
    systemPrompt: prompt.system,
    userMessage: prompt.user,
    outputSchema: dailyBriefResultSchema,
    userId: user.id,
  });

  if (!result.data) {
    return fail(result.audit.errorMessage ?? "Couldn't generate the brief. Try again.", "AI_ERROR");
  }

  // Re-parse through the same schema (DL-025: ExecuteAgentParams<T>'s
  // ZodType<T> infers .default() fields as optional — sharpens the
  // type without touching the frozen AI Core).
  const brief: DailyBriefResult = dailyBriefResultSchema.parse(result.data);

  const { data: saved, error: saveError } = await supabase
    .from("daily_briefs")
    .upsert(
      {
        user_id: user.id,
        brief_date: todayDateString(),
        priorities: JSON.parse(JSON.stringify(brief.priorities)),
        follow_ups_due: JSON.parse(JSON.stringify(brief.follow_ups_due)),
        hot_leads: JSON.parse(JSON.stringify(brief.hot_leads)),
        companies_changing: JSON.parse(JSON.stringify(brief.companies_changing)),
        recommendations: JSON.parse(JSON.stringify(brief.recommendations)),
        stats: JSON.parse(JSON.stringify(brief.stats)),
        full_brief: brief.full_brief,
      },
      { onConflict: "user_id,brief_date" }
    )
    .select("*")
    .single();

  if (saveError || !saved) {
    return fail("Brief generated but couldn't be saved. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/dashboard");
  return ok(saved);
}

/** Deterministic stats — pure counts, no AI. */
async function gatherStats(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<DailyBriefResult["stats"]> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const todayStr = todayDateString();

  const [
    { count: totalCompanies },
    { count: totalContacts },
    { count: callsThisWeek },
    { count: emailsThisWeek },
    { count: pendingFollowUps },
    { count: overdueItems },
  ] = await Promise.all([
    supabase.from("companies").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_active", true),
    supabase.from("contacts").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_active", true),
    supabase.from("interactions").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("channel", "call").gte("occurred_at", sevenDaysAgo),
    supabase.from("emails").select("id", { count: "exact", head: true }).eq("user_id", userId).not("sent_at", "is", null).gte("sent_at", sevenDaysAgo),
    supabase.from("action_items").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "pending"),
    supabase.from("action_items").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "pending").lt("due_date", todayStr),
  ]);

  return {
    total_companies: totalCompanies ?? 0,
    total_contacts: totalContacts ?? 0,
    calls_this_week: callsThisWeek ?? 0,
    emails_this_week: emailsThisWeek ?? 0,
    pending_follow_ups: pendingFollowUps ?? 0,
    overdue_items: overdueItems ?? 0,
  };
}
