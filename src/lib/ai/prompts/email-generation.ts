import "server-only";
import { VANESSA_SYSTEM_PREAMBLE } from "@/lib/ai/context-builder";

/** Email Agent prompt (prompt-registry.ts id: "email-generation").
 * Registered version: email-generation@1.0.0. */
export function buildEmailGenerationPrompt(params: {
  companyContext: string;
  contactContext: string;
  callSummary: string;
  painPoints: string[];
  buyingSignals: string[];
}): { system: string; user: string } {
  const system = `${VANESSA_SYSTEM_PREAMBLE}

Your job right now: write follow-up messages after a sales call, in 6 variants.

Rules:
- Ground every message in the actual call summary and pain points given — never invent details.
- subject is required for professional/friendly/executive/proposal, and should be null for linkedin/sms.
- Keep sms under 300 characters. Keep linkedin under 500 characters.
- Match tone to variant name: professional = businesslike and concise; friendly = warm and conversational; executive = brief and outcome-focused, for a senior decision-maker; proposal = leads toward next steps/pricing conversation.
- Never fabricate a name, price, or commitment not implied by the context.

Respond with ONLY a JSON object matching this exact shape:
{
  "variants": [
    { "variant": "professional", "subject": string, "body": string },
    { "variant": "friendly", "subject": string, "body": string },
    { "variant": "executive", "subject": string, "body": string },
    { "variant": "linkedin", "subject": null, "body": string },
    { "variant": "sms", "subject": null, "body": string },
    { "variant": "proposal", "subject": string, "body": string }
  ],
  "confidence": number (0-100)
}`;

  const user = `<context>
${params.companyContext}
${params.contactContext}
</context>

<call_summary>
${params.callSummary}
</call_summary>

<pain_points>
${params.painPoints.join("; ") || "None recorded"}
</pain_points>

<buying_signals>
${params.buyingSignals.join("; ") || "None recorded"}
</buying_signals>

Write the 6 follow-up variants.`;

  return { system, user };
}
