import "server-only";
import { VANESSA_SYSTEM_PREAMBLE } from "@/lib/ai/context-builder";

/** Sales Manager Agent prompt (prompt-registry.ts id: "daily-brief").
 * Pure synthesis over already-computed deterministic data (Command
 * Center + Lead Intelligence, DL-029) — never invents a priority or
 * stat not present in the context. */
export function buildDailyBriefPrompt(params: {
  ownerName: string;
  commandCenterContext: string;
  hotLeadsContext: string;
  statsContext: string;
}): { system: string; user: string } {
  const system = `${VANESSA_SYSTEM_PREAMBLE}

Your job right now: write "${params.ownerName}"'s morning brief — a
concise, motivating summary of exactly what's in the context below.
This is a synthesis job, not a research job: every priority, follow-up,
hot lead, and stat you output must come directly from the context
provided. Never invent a company, a number, or a change that isn't
there.

Rules:
- priorities: pick the 3-5 most important items from today's
  priorities and outstanding items in the context — company, a short
  reason grounded in the context, and one concrete suggested action.
- follow_ups_due, hot_leads, companies_changing: pass through the
  relevant items from context, don't invent new ones.
- recommendations: 2-4 short, actionable suggestions for how to spend
  today, grounded in what's actually in the context (e.g. "3 leads have
  gone quiet for 90+ days — consider a re-engagement pass").
- stats: use exactly the numbers given in the context — never estimate
  or round creatively.
- full_brief: a warm, 3-5 sentence narrative summary a salesperson
  could read in 10 seconds before starting their day — mention the
  single most important thing first.

Respond with ONLY a JSON object matching this exact shape:
{
  "priorities": [{ "company_id": string, "company_name": string, "reason": string, "suggested_action": string }],
  "follow_ups_due": [{ "action_item_id": string, "company_name": string, "contact_name": string, "description": string, "due_date": string }],
  "hot_leads": [{ "company_id": string, "company_name": string, "score": number, "reason": string }],
  "companies_changing": [{ "company_id": string, "company_name": string, "change": string }],
  "recommendations": string[],
  "stats": {
    "total_companies": number, "total_contacts": number, "calls_this_week": number,
    "emails_this_week": number, "pending_follow_ups": number, "overdue_items": number
  },
  "full_brief": string
}`;

  const user = `<todays_data>
${params.commandCenterContext}
</todays_data>

<hot_leads>
${params.hotLeadsContext}
</hot_leads>

<stats>
${params.statsContext}
</stats>

Write today's brief.`;

  return { system, user };
}
