import "server-only";
import type { Company } from "@/types/company";
import type { Contact } from "@/types/contact";
import type { VariableMap } from "./variables";

/**
 * Resolves the 5 supported template variables from real records
 * (Module 8's Templates/Editor requirement: {{contact_name}},
 * {{company_name}}, {{relationship_score}}, {{last_interaction}},
 * {{owner_name}}). Pure data mapping — no I/O itself, the caller
 * supplies already-fetched records.
 */
export function resolveVariableValues(params: {
  company: Company | null;
  contact: Contact | null;
  lastInteractionSummary: string | null;
  ownerName: string;
}): VariableMap {
  return {
    contact_name: params.contact
      ? [params.contact.first_name, params.contact.last_name].filter(Boolean).join(" ")
      : undefined,
    company_name: params.company?.name,
    relationship_score:
      params.company?.ai_relationship_score != null
        ? String(params.company.ai_relationship_score)
        : params.contact?.ai_relationship_score != null
          ? String(params.contact.ai_relationship_score)
          : undefined,
    last_interaction: params.lastInteractionSummary ?? undefined,
    owner_name: params.ownerName,
  };
}
