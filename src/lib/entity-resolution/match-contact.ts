import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { Contact } from "@/types/contact";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Contact matching (Master Spec Section 18.2). Same signal-priority and
 * confidence discipline as match-company.ts: exact signals (email,
 * phone) auto-select when unambiguous; name is fuzzy-matched via the
 * same pg_trgm-backed RPC pattern; role/title alone never auto-selects
 * (too many people share a title). Scoped to a resolved company's
 * contacts first, falling back to the user's full contact list (so a
 * contact reachable through contact_companies history, per Module 4,
 * is still found even if their current company changed).
 */

export type ContactMatchSignal = "email" | "phone" | "name_exact" | "name_fuzzy" | "none";

export interface ContactMatchCandidate {
  contact: Contact;
  confidence: number;
  signal: ContactMatchSignal;
}

export interface ContactMatchResult {
  autoMatch: ContactMatchCandidate | null;
  candidates: ContactMatchCandidate[];
}

export interface ContactMatchHints {
  email?: string | null;
  phone?: string | null;
  name?: string | null;
  companyId?: string | null;
}

const EXACT_SIGNAL_CONFIDENCE = 95;
const NAME_FUZZY_SIMILARITY_THRESHOLD = 0.6;

function normalizePhone(phone: string): string {
  return phone.replace(/[^\d]/g, "");
}

export async function matchContact(
  supabase: SupabaseClient,
  userId: string,
  hints: ContactMatchHints
): Promise<ContactMatchResult> {
  // Signal 1: email (exact, case-insensitive)
  if (hints.email) {
    const { data: matches } = await supabase
      .from("contacts")
      .select("*")
      .eq("user_id", userId)
      .eq("is_active", true)
      .ilike("email", hints.email.trim());
    if (matches && matches.length === 1) {
      return finalize(supabase, userId, {
        autoMatch: { contact: matches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "email" },
        candidates: [{ contact: matches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "email" }],
      });
    }
    if (matches && matches.length > 1) {
      return finalize(supabase, userId, {
        autoMatch: null,
        candidates: matches.map((contact) => ({ contact, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "email" as const })),
      });
    }
  }

  // Signal 2: phone (exact, normalized)
  if (hints.phone) {
    const normalized = normalizePhone(hints.phone);
    if (normalized.length >= 7) {
      const { data: allContacts } = await supabase
        .from("contacts")
        .select("*")
        .eq("user_id", userId)
        .eq("is_active", true);
      const matches = (allContacts ?? []).filter((c) => c.phone && normalizePhone(c.phone) === normalized);
      if (matches.length === 1) {
        return finalize(supabase, userId, {
          autoMatch: { contact: matches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "phone" },
          candidates: [{ contact: matches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "phone" }],
        });
      }
      if (matches.length > 1) {
        return finalize(supabase, userId, {
          autoMatch: null,
          candidates: matches.map((contact) => ({ contact, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "phone" as const })),
        });
      }
    }
  }

  // Signal 3: name — exact then fuzzy, scoped to the resolved company
  // first (if provided), then the user's full contact list.
  if (hints.name && hints.name.trim().length > 0) {
    const trimmedName = hints.name.trim();

    let exactQuery = supabase
      .from("contacts")
      .select("*")
      .eq("user_id", userId)
      .eq("is_active", true);
    if (hints.companyId) exactQuery = exactQuery.eq("primary_company_id", hints.companyId);

    const { data: allForExactCheck } = await exactQuery;
    const exactMatches = (allForExactCheck ?? []).filter(
      (c) => `${c.first_name} ${c.last_name ?? ""}`.trim().toLowerCase() === trimmedName.toLowerCase()
    );

    if (exactMatches.length === 1) {
      return finalize(supabase, userId, {
        autoMatch: { contact: exactMatches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "name_exact" },
        candidates: [{ contact: exactMatches[0]!, confidence: EXACT_SIGNAL_CONFIDENCE, signal: "name_exact" }],
      });
    }

    const { data: fuzzyMatches } = await supabase.rpc("match_contacts_by_name", {
      query_name: trimmedName,
      match_user_id: userId,
      similarity_threshold: NAME_FUZZY_SIMILARITY_THRESHOLD,
      match_count: 10,
    });

    if (fuzzyMatches && fuzzyMatches.length > 0) {
      const contactIds = fuzzyMatches.map((m) => m.id);
      const { data: contactRows } = await supabase.from("contacts").select("*").in("id", contactIds);
      const byId = new Map((contactRows ?? []).map((c) => [c.id, c]));

      let fuzzyCandidates = fuzzyMatches
        .map((m) => ({ contact: byId.get(m.id), similarity: m.similarity }))
        .filter((c): c is { contact: Contact; similarity: number } => c.contact !== undefined);

      if (hints.companyId) {
        const scoped = fuzzyCandidates.filter((c) => c.contact.primary_company_id === hints.companyId);
        if (scoped.length > 0) fuzzyCandidates = scoped;
      }

      if (fuzzyCandidates.length === 1) {
        const match = fuzzyCandidates[0]!;
        return finalize(supabase, userId, {
          autoMatch: { contact: match.contact, confidence: Math.round(match.similarity * 100), signal: "name_fuzzy" },
          candidates: [{ contact: match.contact, confidence: Math.round(match.similarity * 100), signal: "name_fuzzy" }],
        });
      }
      if (fuzzyCandidates.length > 1) {
        return finalize(supabase, userId, {
          autoMatch: null,
          candidates: fuzzyCandidates.map((c) => ({
            contact: c.contact,
            confidence: Math.round(c.similarity * 100),
            signal: "name_fuzzy" as const,
          })),
        });
      }
    }
  }

  return finalize(supabase, userId, { autoMatch: null, candidates: [] });
}

async function finalize(
  supabase: SupabaseClient,
  userId: string,
  result: ContactMatchResult
): Promise<ContactMatchResult> {
  const best = result.autoMatch ?? result.candidates[0] ?? null;
  try {
    await supabase.from("entity_resolution_log").insert({
      user_id: userId,
      entity_type: "contact",
      match_signal: best?.signal ?? "none",
      confidence: best?.confidence ?? 0,
      auto_selected: result.autoMatch !== null,
      candidate_count: result.candidates.length,
      resolved_contact_id: result.autoMatch?.contact.id ?? null,
    });
  } catch {
    // Best-effort audit log
  }
  return result;
}
