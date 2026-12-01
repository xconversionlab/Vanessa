import type { Database } from "@/types/database";

export type SavedSearch = Database["public"]["Tables"]["saved_searches"]["Row"];
export type SearchHistoryEntry = Database["public"]["Tables"]["search_history"]["Row"];

export const SEARCH_RESULT_TYPES = [
  "company", "contact", "interaction", "promise", "follow_up", "coaching", "email", "fact_change",
] as const;
export type SearchResultType = (typeof SEARCH_RESULT_TYPES)[number];

export const SEARCH_RESULT_TYPE_LABELS: Record<SearchResultType, string> = {
  company: "Company",
  contact: "Contact",
  interaction: "Interaction",
  promise: "Promise",
  follow_up: "Follow-up",
  coaching: "Coaching",
  email: "Email",
  fact_change: "Fact Change",
};

/** One row from the universal_search() RPC (Module 2, extended by
 * Module 12) — the single source of truth for a search result's shape,
 * matching the RPC's RETURNS TABLE exactly. */
export interface SearchResult {
  resultType: SearchResultType;
  resultId: string;
  resultTitle: string;
  resultSubtitle: string | null;
  resultSnippet: string | null;
  relevance: number;
  href?: string;
}

export interface GroupedSearchResults {
  type: SearchResultType;
  label: string;
  results: SearchResult[];
}

/** Quick-launch command palette actions (Module 12) — navigation
 * shortcuts to already-built pages, not new business logic. */
export interface CommandAction {
  id: string;
  label: string;
  description?: string;
  href?: string;
  shortcut?: string;
}
