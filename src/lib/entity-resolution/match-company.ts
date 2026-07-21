import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { Company } from "@/types/company";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Company matching (Master Spec Section 18.1). Runs signals in priority
 * order, cheapest and most reliable first, stopping as soon as a
 * high-confidence single match is found. Every call logs its outcome to
 * entity_resolution_log (migration 00018) regardless of result, so
 * match quality is auditable over time.
 */

export type MatchSignal = "phone" | "dot_number" | "name_exact" | "name_fuzzy" | "email_domain" | "none";

export interface CompanyMatchCandidate {
  company: Company;
  confidence: number; // 0-100
  signal: MatchSignal;
}

export interface CompanyMatchResult {
  /** Populated only when exactly one candidate clears the auto-select
   * threshold for its signal — the caller may proceed without asking
   * the user. */
  autoMatch: CompanyMatchCandidate | null;
  /** All candidates found, for presenting choices when autoMatch is
   * null. Sorted by confidence descending. Empty array (not null) when
   * nothing matched at all — the caller offers "create new company",
   * never a silent auto-create (Section 18.1). */
  candidates: CompanyMatchCandidate[];
}

export interface CompanyMatchHints {
  phone?: string | null;
  dotNumber?: string | null;
  name?: string | null;
  emailDomain?: string | null;
}

/** Signals 1-2 (phone, DOT) are always high-confidence when they
 * resolve to exactly one company — Section 18.1's stated rule. */
const EXACT_SIGNAL_CONFIDENCE = 95;
/** Name matches need to clear this pg_trgm similarity (0-1 scale)
 * AND resolve to exactly one candidate to auto-select (Section 18.1). */
const NAME_FUZZY_SIMILARITY_THRESHOLD = 0.6;
const EMAIL_DOMAIN_CONFIDENCE = 60; // never auto-selects alone — domains are shared by many companies' contacts

function normalizePhone(phone: string): string {
  return phone.replace(/[^\d]/g, "");
}

export async function matchCompany(
  supabase: SupabaseClient,
  userId: string,
  hints: CompanyMatchHints
): Promise<CompanyMatchResult> {
  // Signal 1: phone (exact, normalized)
  if (hints.phone) {
    const normalized = normalizePhone(hints.phone);
    if (normalized.length >= 7) {
      const { data: companies } = await supabase
        .from("companies")
        .select("*")
        .eq("user_id", userId)
        .eq("is_active", true);
      const matches = (companies ?? []).filter(
        (c) => c.phone && normalizePhone(c.phone) === normalized
      );
      if (matches.length === 1) {
        return finalize(supabase, userId, {
          autoMatch: { company: matches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "phone" },
          candidates: [{ company: matches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "phone" }],
        });
      }
      if (matches.length > 1) {
        const candidates = matches.map((company) => ({
          company,
          confidence: EXACT_SIGNAL_CONFIDENCE,
          signal: "phone" as const,
        }));
        return finalize(supabase, userId, { autoMatch: null, candidates });
      }
    }
  }

  // Signal 2: DOT number (exact)
  if (hints.dotNumber) {
    const normalized = hints.dotNumber.trim();
    const { data: matches } = await supabase
      .from("companies")
      .select("*")
      .eq("user_id", userId)
      .eq("is_active", true)
      .eq("dot_number", normalized);
    if (matches && matches.length === 1) {
      return finalize(supabase, userId, {
        autoMatch: { company: matches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "dot_number" },
        candidates: [{ company: matches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "dot_number" }],
      });
    }
    if (matches && matches.length > 1) {
      const candidates = matches.map((company) => ({
        company,
        confidence: EXACT_SIGNAL_CONFIDENCE,
        signal: "dot_number" as const,
      }));
      return finalize(supabase, userId, { autoMatch: null, candidates });
    }
  }

  // Signal 3: name — exact (case-insensitive) then fuzzy (pg_trgm)
  if (hints.name && hints.name.trim().length > 0) {
    const trimmedName = hints.name.trim();

    const { data: exactMatches } = await supabase
      .from("companies")
      .select("*")
      .eq("user_id", userId)
      .eq("is_active", true)
      .ilike("name", trimmedName);

    if (exactMatches && exactMatches.length === 1) {
      return finalize(supabase, userId, {
        autoMatch: { company: exactMatches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "name_exact" },
        candidates: [{ company: exactMatches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "name_exact" }],
      });
    }

    // Fuzzy: real pg_trgm similarity() via the match_companies_by_name()
    // RPC (migration 00018) — uses idx_companies_name_trgm, not an
    // application-side approximation.
    const { data: fuzzyMatches } = await supabase.rpc("match_companies_by_name", {
      query_name: trimmedName,
      match_user_id: userId,
      similarity_threshold: NAME_FUZZY_SIMILARITY_THRESHOLD,
      match_count: 10,
    });

    if (fuzzyMatches && fuzzyMatches.length > 0) {
      const companyIds = fuzzyMatches.map((m) => m.id);
      const { data: companyRows } = await supabase
        .from("companies")
        .select("*")
        .in("id", companyIds);
      const byId = new Map((companyRows ?? []).map((c) => [c.id, c]));

      const fuzzyCandidates = fuzzyMatches
        .map((m) => ({ company: byId.get(m.id), similarity: m.similarity }))
        .filter((c): c is { company: Company; similarity: number } => c.company !== undefined);

      if (fuzzyCandidates.length === 1) {
        const match = fuzzyCandidates[0]!;
        return finalize(supabase, userId, {
          autoMatch: {
            company: match.company,
            confidence: Math.round(match.similarity * 100),
            signal: "name_fuzzy",
          },
          candidates: [{ company: match.company, confidence: Math.round(match.similarity * 100), signal: "name_fuzzy" }],
        });
      }
      if (fuzzyCandidates.length > 1) {
        const candidates = fuzzyCandidates.map((c) => ({
          company: c.company,
          confidence: Math.round(c.similarity * 100),
          signal: "name_fuzzy" as const,
        }));
        return finalize(supabase, userId, { autoMatch: null, candidates });
      }
    }
  }

  // Signal 4: email domain — never auto-selects alone (a shared/generic
  // domain could match many companies), always presented as choices.
  if (hints.emailDomain) {
    const domain = hints.emailDomain.toLowerCase();
    const { data: allCompanies } = await supabase
      .from("companies")
      .select("*")
      .eq("user_id", userId)
      .eq("is_active", true);
    const candidates = (allCompanies ?? [])
      .filter((c) => c.email && c.email.toLowerCase().split("@")[1] === domain)
      .map((company) => ({ company, confidence: EMAIL_DOMAIN_CONFIDENCE, signal: "email_domain" as const }));
    if (candidates.length > 0) {
      return finalize(supabase, userId, { autoMatch: null, candidates });
    }
  }

  // No structured signal matched anything.
  return finalize(supabase, userId, { autoMatch: null, candidates: [] });
}


async function finalize(
  supabase: SupabaseClient,
  userId: string,
  result: CompanyMatchResult
): Promise<CompanyMatchResult> {
  const best = result.autoMatch ?? result.candidates[0] ?? null;
  try {
    await supabase.from("entity_resolution_log").insert({
      user_id: userId,
      entity_type: "company",
      match_signal: best?.signal ?? "none",
      confidence: best?.confidence ?? 0,
      auto_selected: result.autoMatch !== null,
      candidate_count: result.candidates.length,
      resolved_company_id: result.autoMatch?.company.id ?? null,
    });
  } catch {
    // Best-effort audit log — never blocks the match result itself.
  }
  return result;
}
