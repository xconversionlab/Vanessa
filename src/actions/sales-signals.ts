"use server";

import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { fail, ok, type ActionResult } from "@/lib/utils/errors";
import { RESCUE_STAGES, RESCUE_THRESHOLD_DAYS, stageAgeDays, type RescueItem } from "@/lib/sales/signals";

/** Saved stage dates only. No AI, fabricated revenue, or guesses about contact. */
export async function getDealRescue(): Promise<ActionResult<RescueItem[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const now = Date.now();
  const cutoff = new Date(now - RESCUE_THRESHOLD_DAYS * 86_400_000).toISOString();
  const { data, error } = await auth.supabase.from("companies")
    .select("id,name,lead_stage,stage_changed_at")
    .eq("user_id", auth.user.id)
    .eq("is_active", true)
    .in("lead_stage", [...RESCUE_STAGES])
    .lte("stage_changed_at", cutoff)
    .order("stage_changed_at", { ascending: true })
    .limit(12);
  if (error) return fail("Deal rescue is temporarily unavailable", "DATABASE_ERROR");
  return ok((data ?? []).flatMap(company => {
    const days = stageAgeDays(company.lead_stage, company.stage_changed_at, now);
    return days === null ? [] : [{ companyId: company.id, name: company.name, stage: company.lead_stage, days }];
  }));
}
