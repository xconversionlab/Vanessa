/**
 * Template variable substitution (Module 8). Pure functions, no I/O —
 * the caller resolves values from company/contact/user records and
 * passes them in as a flat map.
 */

export const SUPPORTED_VARIABLES = [
  "contact_name",
  "company_name",
  "relationship_score",
  "last_interaction",
  "owner_name",
] as const;

export type VariableName = (typeof SUPPORTED_VARIABLES)[number];
export type VariableMap = Partial<Record<VariableName, string>>;

const VARIABLE_PATTERN = /\{\{(\w+)\}\}/g;

/** Extracts every {{variable}} token from a template body/subject,
 * deduplicated, in first-appearance order. Used to populate
 * email_templates.variables at save time and to validate a template
 * only references supported variables. */
export function extractVariables(text: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(VARIABLE_PATTERN)) {
    const name = match[1];
    if (name && !seen.has(name)) {
      seen.add(name);
      found.push(name);
    }
  }
  return found;
}

export function validateTemplateVariables(text: string): { valid: boolean; unknownVariables: string[] } {
  const used = extractVariables(text);
  const unknown = used.filter((v) => !(SUPPORTED_VARIABLES as readonly string[]).includes(v));
  return { valid: unknown.length === 0, unknownVariables: unknown };
}

/** Substitutes every {{variable}} occurrence with its resolved value.
 * A variable with no value in the map is left as the literal
 * "{{variable_name}}" text rather than silently becoming an empty
 * string — a missing value should be visibly wrong in preview, not
 * silently blank in a sent email. */
export function substituteVariables(text: string, values: VariableMap): string {
  return text.replace(VARIABLE_PATTERN, (match, name: string) => {
    const value = values[name as VariableName];
    return value !== undefined && value !== null && value !== "" ? value : match;
  });
}
