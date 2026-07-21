import "server-only";
import type { Company } from "@/types/company";
import type { Contact } from "@/types/contact";

/**
 * Context Builder (Module 6). Transforms database records into the XML
 * context blocks injected into agent prompts (Master Spec Section 6.3
 * rule 2: "All relevant data is injected as structured XML blocks").
 *
 * Every function here is a pure transform (record → string) with no
 * side effects — data fetching happens in the calling Server Action,
 * not here. This separation means context builders are independently
 * testable (no Supabase mock needed) and reusable across agents that
 * need the same context shape.
 */

export function buildCompanyContext(company: Company): string {
  const facts = [
    company.name && `<name>${esc(company.name)}</name>`,
    company.company_type && `<type>${esc(company.company_type)}</type>`,
    company.dot_number && `<dot_number>${esc(company.dot_number)}</dot_number>`,
    company.fleet_size != null && `<fleet_size>${company.fleet_size}</fleet_size>`,
    company.owner_name && `<owner>${esc(company.owner_name)}</owner>`,
    company.city && `<city>${esc(company.city)}</city>`,
    company.state && `<state>${esc(company.state)}</state>`,
    company.phone && `<phone>${esc(company.phone)}</phone>`,
    company.email && `<email>${esc(company.email)}</email>`,
    company.website && `<website>${esc(company.website)}</website>`,
    company.number_of_stations != null && `<stations>${company.number_of_stations}</stations>`,
    company.has_internal_recruiter != null && `<has_internal_recruiter>${company.has_internal_recruiter}</has_internal_recruiter>`,
    company.currently_hiring != null && `<currently_hiring>${company.currently_hiring}</currently_hiring>`,
    company.outsources_recruiting != null && `<outsources_recruiting>${company.outsources_recruiting}</outsources_recruiting>`,
    company.recruitment_vendor && `<recruitment_vendor>${esc(company.recruitment_vendor)}</recruitment_vendor>`,
    company.lead_stage && `<stage>${esc(company.lead_stage)}</stage>`,
    company.notes && `<notes>${esc(company.notes)}</notes>`,
  ].filter(Boolean);

  return `<company>\n${facts.join("\n")}\n</company>`;
}

export function buildContactContext(contact: Contact): string {
  const facts = [
    `<name>${esc(contact.first_name)}${contact.last_name ? " " + esc(contact.last_name) : ""}</name>`,
    contact.title && `<title>${esc(contact.title)}</title>`,
    contact.role && `<role>${esc(contact.role)}</role>`,
    contact.phone && `<phone>${esc(contact.phone)}</phone>`,
    contact.email && `<email>${esc(contact.email)}</email>`,
    contact.preferred_contact_method && `<preferred_contact>${esc(contact.preferred_contact_method)}</preferred_contact>`,
    contact.best_time_to_call && `<best_time>${esc(contact.best_time_to_call)}</best_time>`,
    contact.notes && `<notes>${esc(contact.notes)}</notes>`,
    contact.ai_communication_style && `<communication_style>${esc(contact.ai_communication_style)}</communication_style>`,
    contact.ai_personality_type && `<personality>${esc(contact.ai_personality_type)}</personality>`,
  ].filter(Boolean);

  return `<contact>\n${facts.join("\n")}\n</contact>`;
}

export function buildInteractionContext(
  interaction: {
    channel: string;
    direction: string;
    occurred_at: string;
    outcome: string | null;
    ai_summary: string | null;
    ai_crm_notes: string | null;
    ai_pain_points: unknown;
    ai_buying_signals: unknown;
    ai_objections: unknown;
    ai_promises_made: unknown;
    ai_promises_received: unknown;
  }
): string {
  const parts = [
    `<channel>${esc(interaction.channel)}</channel>`,
    `<direction>${esc(interaction.direction)}</direction>`,
    `<date>${esc(interaction.occurred_at.slice(0, 10))}</date>`,
    interaction.outcome && `<outcome>${esc(interaction.outcome)}</outcome>`,
    interaction.ai_summary && `<summary>${esc(interaction.ai_summary)}</summary>`,
    interaction.ai_crm_notes && `<notes>${esc(interaction.ai_crm_notes)}</notes>`,
    formatJsonArray("pain_points", interaction.ai_pain_points),
    formatJsonArray("buying_signals", interaction.ai_buying_signals),
    formatJsonArray("objections", interaction.ai_objections),
    formatJsonArray("promises_made", interaction.ai_promises_made),
    formatJsonArray("promises_received", interaction.ai_promises_received),
  ].filter(Boolean);

  return `<interaction>\n${parts.join("\n")}\n</interaction>`;
}

export function buildInteractionsContext(
  interactions: Parameters<typeof buildInteractionContext>[0][]
): string {
  if (interactions.length === 0) return "<previous_interactions>None</previous_interactions>";
  return `<previous_interactions>\n${interactions.map(buildInteractionContext).join("\n")}\n</previous_interactions>`;
}

/** The domain-specific system prompt preamble shared across all agents
 * (Master Spec Section 6.3 rule 1). Individual agents append their
 * own instructions after this. */
export const VANESSA_SYSTEM_PREAMBLE = `You are Vanessa, an AI Sales Intelligence Agent for a Sales Development Representative selling recruitment and operations support services to Amazon DSPs, Amazon Freight Partners, FedEx Linehaul Contractors, and FedEx Pickup & Delivery Contractors.

You analyze sales data with precision. You never invent information. When uncertain, set the field to null rather than guessing. You clearly distinguish between facts extracted from transcripts/data and your own inferences.

Respond with ONLY valid JSON matching the schema provided. No markdown fences. No commentary before or after the JSON.`;

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatJsonArray(tag: string, value: unknown): string | false {
  if (!Array.isArray(value) || value.length === 0) return false;
  return `<${tag}>${value.map(String).join("; ")}</${tag}>`;
}
