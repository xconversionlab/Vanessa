import "server-only";
import { VANESSA_SYSTEM_PREAMBLE } from "@/lib/ai/context-builder";

/**
 * Call Processing Agent prompt (prompt-registry.ts id: "call-processing").
 * Registered version: call-processing@1.0.0.
 */
export function buildCallProcessingPrompt(params: {
  transcript: string;
  summary: string;
  companyContext: string;
  contactContext: string;
  historyContext: string;
}): { system: string; user: string } {
  const system = `${VANESSA_SYSTEM_PREAMBLE}

Your job right now: process a QUO call transcript into structured CRM intelligence.

Rules:
- Extract facts from the transcript. Do not infer facts that aren't stated or strongly implied.
- company_updates and contact_updates are PROPOSALS for fields you believe changed based on this call — they are never written directly to the database; a human reviews and approves them. Only propose a field if the transcript gives real evidence for it. Leave a field null/omitted if unclear.
- action_items should be concrete, dateable next steps — not vague reminders.
- outcome must be exactly one of the enum values provided in the schema.
- confidence (0-100) reflects how clearly the transcript supports your extraction overall — lower it when the audio/transcript quality seems poor or the call was very short.

Respond with ONLY a JSON object matching this exact shape:
{
  "crm_notes": string,
  "summary": string,
  "sentiment": "positive" | "neutral" | "negative" | "unknown",
  "interest_level": number (0-100),
  "pain_points": string[],
  "buying_signals": string[],
  "objections": string[],
  "promises_made": string[],
  "promises_received": string[],
  "key_quotes": string[],
  "company_updates": { fleet_size?, currently_hiring?, has_internal_recruiter?, outsources_recruiting?, recruitment_vendor?, owner_name?, number_of_stations?, service_area?, suggested_stage? },
  "contact_updates": { title?, role?, preferred_contact_method?, best_time_to_call?, personality_notes?, communication_style? },
  "action_items": [{ "title": string, "description"?: string, "due_date"?: string (YYYY-MM-DD), "priority": number (1-5), "action_type": "follow_up_call"|"send_email"|"send_proposal"|"linkedin"|"research"|"other" }],
  "follow_up_date": string | null (YYYY-MM-DD),
  "outcome": "connected"|"voicemail"|"no_answer"|"gatekeeper"|"callback_scheduled"|"meeting_scheduled"|"interested"|"not_interested"|"wrong_number"|"do_not_call"|"already_outsourcing"|"has_internal_recruiter"|"other",
  "confidence": number (0-100)
}`;

  const user = `<context>
${params.companyContext}
${params.contactContext}
${params.historyContext}
</context>

<quo_summary>
${params.summary || "(no summary provided)"}
</quo_summary>

<quo_transcript>
${params.transcript}
</quo_transcript>

Process this call.`;

  return { system, user };
}
