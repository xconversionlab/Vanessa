import "server-only";
import type { PromptRegistryEntry } from "./types";

/**
 * Prompt Registry (Module 6). The single source of truth for every
 * prompt template in the system. Every prompt MUST be registered here
 * before any agent can use it — an unregistered prompt ID at call time
 * is a hard error, not a silent fallback.
 *
 * Bumping a prompt's version is a Decision Log entry (Master Spec
 * Section 17.3). The version string follows `<agent>@<semver>`, and the
 * history is tracked via git + the Decision Log, not in this registry
 * itself (no change-history array that grows forever).
 */

const registry = new Map<string, PromptRegistryEntry>();

export function registerPrompt(entry: PromptRegistryEntry): void {
  registry.set(entry.id, entry);
}

export function getPrompt(id: string): PromptRegistryEntry {
  const entry = registry.get(id);
  if (!entry) {
    throw new Error(
      `Prompt "${id}" is not registered. Every prompt must be registered ` +
        `in src/lib/ai/prompt-registry.ts before use.`
    );
  }
  return entry;
}

export function getPromptVersion(id: string): string {
  return getPrompt(id).version;
}

export function getAllPrompts(): PromptRegistryEntry[] {
  return Array.from(registry.values());
}

// ─── PROMPT REGISTRATIONS ────────────────────────────────────────────
// Agents register their prompts here as they are built (Modules 7-12).
// Module 6 ships the registry infrastructure and placeholder entries
// for each agent so the framework's tests and self-review can verify
// the full pipeline end-to-end. Real prompt text lives in
// src/lib/ai/prompts/<agent>.ts, not here — this is metadata only.

registerPrompt({
  id: "lead-research",
  version: "lead-research@1.0.0",
  agent: "Lead Research Agent",
  purpose: "Enrich a company record with fleet, ownership, hiring, and opportunity data",
  expectedInputs: ["company name", "company_type", "dot_number", "existing company record"],
  expectedOutputs: ["LeadResearchResult"],
  temperature: 0.2,
  maxTokens: 4096,
  model: "gemini-2.5-flash",
});

registerPrompt({
  id: "pre-call-brief",
  version: "pre-call-brief@1.0.0",
  agent: "Pre-Call Brief Agent",
  purpose: "Generate a 10-second briefing before a call",
  expectedInputs: ["company record", "contacts", "last 10 interactions", "action items", "promises"],
  expectedOutputs: ["PreCallBriefResult"],
  temperature: 0.3,
  maxTokens: 2048,
  model: "gemini-2.5-flash",
});

registerPrompt({
  id: "call-processing",
  version: "call-processing@1.0.0",
  agent: "Call Processing Agent",
  purpose: "Extract structured CRM intelligence from a QUO transcript",
  expectedInputs: ["transcript", "summary", "company record", "contact record", "last 5 interactions"],
  expectedOutputs: ["CallProcessingResult"],
  temperature: 0.1,
  maxTokens: 8192,
  model: "gemini-2.5-flash",
});

registerPrompt({
  id: "email-generation",
  version: "email-generation@1.0.0",
  agent: "Email Agent",
  purpose: "Generate follow-up email variants from an interaction or cold outreach",
  expectedInputs: ["interaction record", "company record", "contact record", "last 5 interactions"],
  expectedOutputs: ["EmailGenerationResult"],
  temperature: 0.5,
  maxTokens: 4096,
  model: "gemini-2.5-flash",
});

registerPrompt({
  id: "coaching",
  version: "coaching@1.0.0",
  agent: "Sales Coach Agent",
  purpose: "Score a call across 9 dimensions and provide specific coaching",
  expectedInputs: ["transcript", "summary", "outcome", "last 5 coaching_summaries"],
  expectedOutputs: ["CoachingResult"],
  temperature: 0.2,
  maxTokens: 4096,
  model: "gemini-2.5-flash",
});

registerPrompt({
  id: "pattern-intelligence",
  version: "pattern-intelligence@1.0.0",
  agent: "Pattern Intelligence Agent",
  purpose: "Identify winning patterns across successful calls",
  expectedInputs: ["successful interactions batch", "transcripts", "coaching scores"],
  expectedOutputs: ["pattern rows"],
  temperature: 0.3,
  maxTokens: 8192,
  model: "gemini-2.5-flash",
});

registerPrompt({
  id: "daily-brief",
  version: "daily-brief@1.0.0",
  agent: "Sales Manager Agent",
  purpose: "Generate the morning brief with priorities, follow-ups, and recommendations",
  expectedInputs: ["companies with pending follow-ups", "overdue items", "recent interactions", "stats"],
  expectedOutputs: ["DailyBriefResult"],
  temperature: 0.4,
  maxTokens: 4096,
  model: "gemini-2.5-flash",
});

registerPrompt({
  id: "entity-resolution",
  version: "entity-resolution@1.0.0",
  agent: "Entity Resolution (Universal Processing Contract Stage 0, Master Spec Section 18.1 signal 5)",
  purpose:
    "Disambiguate a company/contact mentioned by name or nickname in free text, only when deterministic signals (phone, DOT, exact/fuzzy name, email domain) found no high-confidence match — a disambiguator over a pre-filtered candidate list, never a full-database semantic search",
  expectedInputs: ["transcript excerpt", "candidate companies/contacts from pg_trgm pre-filtering"],
  expectedOutputs: ["ranked candidate list with confidence"],
  temperature: 0.1,
  maxTokens: 1024,
  model: "gemini-2.5-flash",
});

registerPrompt({
  id: "email-composer",
  version: "email-composer@1.0.0",
  agent: "Email Composer Agent (Module 8 — standalone composer, distinct from email-generation's post-call 6-variant set)",
  purpose: "Generate ONE email of a specified type (introduction, follow-up, meeting request, thank-you, cold outreach, relationship follow-up, recruiting, proposal follow-up, re-engagement, or custom) on demand, not tied to a just-processed call",
  expectedInputs: ["email type", "optional custom instructions", "company context", "contact context", "recent interactions", "owner name"],
  expectedOutputs: ["EmailComposerResult"],
  temperature: 0.5,
  maxTokens: 2048,
  model: "gemini-2.5-flash",
});
