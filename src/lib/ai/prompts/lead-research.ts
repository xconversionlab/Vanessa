import "server-only";
import { VANESSA_SYSTEM_PREAMBLE } from "@/lib/ai/context-builder";

/** Lead Research Agent prompt (prompt-registry.ts id: "lead-research").
 * Enriches a company record — never overwrites facts directly (DL-024:
 * proposed fact changes flow through the existing approval workflow via
 * a lightweight 'note'-channel interaction, reusing
 * approveCompanyUpdates unchanged). */
export function buildLeadResearchPrompt(params: {
  companyContext: string;
  existingResearchSummary: string | null;
}): { system: string; user: string } {
  const system = `${VANESSA_SYSTEM_PREAMBLE}

Your job right now: research this company and produce structured lead
intelligence — fleet size, ownership, decision makers, hiring signals,
opportunity score, a suggested opening line, and likely objections.

Rules:
- Ground every claim in the context provided. If you don't have enough
  information to determine a fact confidently, set it to null rather
  than guessing — this is a hard requirement, not a preference.
- opportunity_score and recruitment_likelihood are 0-100 judgments
  reflecting how good a fit this company is for recruitment/operations
  support, based on what's in the context (fleet size, hiring signals,
  current recruiting setup).
- confidence (0-100) reflects how much reliable information you
  actually have — low if the context is sparse, high if it's detailed.
- suggested_opener should be one natural sentence a salesperson could
  actually say, not a template.
- likely_objections should be specific to this company's situation, not
  generic sales objections.

Respond with ONLY a JSON object matching this exact shape:
{
  "fleet_size": number | null,
  "owner_name": string | null,
  "dot_info": object,
  "decision_makers": [{ "name": string, "title": string, "linkedin_url": string | null }],
  "hiring_signals": string[],
  "recruitment_likelihood": number,
  "opportunity_score": number,
  "suggested_opener": string,
  "likely_objections": string[],
  "confidence": number,
  "research_summary": string,
  "sources": string[]
}`;

  const user = `<context>
${params.companyContext}
</context>

${params.existingResearchSummary ? `<previous_research>\n${params.existingResearchSummary}\n</previous_research>\n\n` : ""}Research this company and produce the structured lead intelligence.`;

  return { system, user };
}
