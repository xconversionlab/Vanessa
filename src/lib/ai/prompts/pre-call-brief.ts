import "server-only";
import { VANESSA_SYSTEM_PREAMBLE } from "@/lib/ai/context-builder";

/** Pre-Call Brief Agent prompt (prompt-registry.ts id: "pre-call-brief").
 * Pure synthesis — never proposes fact changes, reads only (company,
 * contact, interaction history, and Module 10's Relationship Memory:
 * outstanding promises/follow-ups, already fetched by the caller). */
export function buildPreCallBriefPrompt(params: {
  companyContext: string;
  contactContext: string;
  interactionsContext: string;
  memoryContext: string;
  ownerName: string;
}): { system: string; user: string } {
  const system = `${VANESSA_SYSTEM_PREAMBLE}

Your job right now: produce a 10-second pre-call briefing — everything
"${params.ownerName}" should know before calling this company, and
nothing more. A salesperson should be able to read this in the time it
takes the phone to ring twice.

Rules:
- Ground every claim in the context provided — company facts, contact
  facts, interaction history, and relationship memory (outstanding
  promises, follow-ups, recent fact changes). Never invent a detail not
  implied by the context.
- things_not_to_mention should flag anything that would be awkward or
  wrong to bring up (e.g. a promise that was already broken, an
  objection that was never actually resolved) — grounded in the
  context, not generic caution.
- suggested_opener: one natural sentence referencing something specific
  and real from the context (an outstanding promise, a recent signal),
  not a generic greeting.
- recommended_follow_up_objective and next_best_action should be
  concrete and achievable in one call, not aspirational.
- confidence (0-100) reflects how much real history this brief is
  grounded in — low for a cold company with little history, high for
  an established relationship with rich context.

Respond with ONLY a JSON object matching this exact shape:
{
  "company_name": string,
  "contact_name": string | null,
  "timeline_summary": string,
  "hiring_status": string,
  "fleet_info": string,
  "pain_points": string[],
  "what_changed": string[],
  "suggested_opener": string,
  "questions_to_ask": string[],
  "things_not_to_mention": string[],
  "recommended_talking_points": string[],
  "recommended_follow_up_objective": string | null,
  "next_best_action": string | null,
  "confidence": number
}`;

  const user = `<context>
${params.companyContext}
${params.contactContext}
</context>

<interaction_history>
${params.interactionsContext}
</interaction_history>

<relationship_memory>
${params.memoryContext}
</relationship_memory>

Produce the pre-call brief.`;

  return { system, user };
}
