/**
 * Deterministic memory insights (Module 10, DL-021). Pure functions,
 * no I/O, no AI call — every insight is computed directly from
 * accumulated evidence the caller already fetched. "Never invent
 * information" is enforced structurally: these functions only ever
 * aggregate/count/sort what's passed in, never infer or guess.
 */

interface CompanyActivitySummary {
  companyId: string;
  companyName: string;
  interactionDates: string[]; // ISO timestamps, all interactions for this company
  lastInteractionAt: string | null;
}

export function findLongestInactiveRelationships(
  companies: CompanyActivitySummary[],
  now: Date = new Date()
): { companyId: string; companyName: string; daysSinceLastContact: number }[] {
  return companies
    .filter((c) => c.lastInteractionAt !== null)
    .map((c) => ({
      companyId: c.companyId,
      companyName: c.companyName,
      daysSinceLastContact: Math.floor((now.getTime() - new Date(c.lastInteractionAt!).getTime()) / 86_400_000),
    }))
    .sort((a, b) => b.daysSinceLastContact - a.daysSinceLastContact);
}

export function findMostEngagedCompanies(
  companies: CompanyActivitySummary[]
): { companyId: string; companyName: string; interactionCount: number }[] {
  return companies
    .map((c) => ({ companyId: c.companyId, companyName: c.companyName, interactionCount: c.interactionDates.length }))
    .sort((a, b) => b.interactionCount - a.interactionCount);
}

interface OverdueFollowUpSummary {
  companyId: string;
  companyName: string;
  overdueActionItems: number;
}

export function findFrequentlyDelayedFollowUps(
  summaries: OverdueFollowUpSummary[]
): { companyId: string; companyName: string; overdueCount: number }[] {
  return summaries
    .filter((s) => s.overdueActionItems > 0)
    .map((s) => ({ companyId: s.companyId, companyName: s.companyName, overdueCount: s.overdueActionItems }))
    .sort((a, b) => b.overdueCount - a.overdueCount);
}

export function findMostCommonObjections(
  allObjections: string[][]
): { text: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const objectionsForOneCall of allObjections) {
    // Dedupe within a single call — the same objection raised twice in
    // one conversation is still one instance of that objection pattern.
    const unique = new Set(objectionsForOneCall.map((o) => o.trim().toLowerCase()));
    for (const o of unique) {
      counts.set(o, (counts.get(o) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([text, count]) => ({ text, count }))
    .filter((o) => o.count >= 2) // a single occurrence isn't a "common" objection yet
    .sort((a, b) => b.count - a.count);
}

interface ResponseTimeSummary {
  companyId: string;
  companyName: string;
  responseDaysSamples: number[]; // days between an outbound touch and the next inbound response
}

export function findFastestRespondingCompanies(
  summaries: ResponseTimeSummary[]
): { companyId: string; companyName: string; avgResponseDays: number }[] {
  return summaries
    .filter((s) => s.responseDaysSamples.length > 0)
    .map((s) => ({
      companyId: s.companyId,
      companyName: s.companyName,
      avgResponseDays: Math.round((s.responseDaysSamples.reduce((a, b) => a + b, 0) / s.responseDaysSamples.length) * 10) / 10,
    }))
    .sort((a, b) => a.avgResponseDays - b.avgResponseDays);
}
