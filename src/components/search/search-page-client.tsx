"use client";

import { useState, useTransition, useEffect } from "react";
import Link from "next/link";
import { Search, Save, Trash2, Clock } from "lucide-react";
import { universalSearch, createSavedSearch, deleteSavedSearch } from "@/actions/search";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import type { GroupedSearchResults, SavedSearch, SearchHistoryEntry } from "@/types/search";

function resultHref(type: string, id: string): string {
  switch (type) {
    case "company":
      return `/companies/${id}`;
    case "contact":
      return `/contacts/${id}`;
    case "interaction":
    case "coaching":
      return `/coaching/${id}`;
    case "promise":
    case "fact_change":
      return "/relationships";
    case "follow_up":
      return "/dashboard";
    case "email":
      return "/emails";
    default:
      return "/dashboard";
  }
}

/** Full search page (Module 12) — grouped results, saved searches,
 * recent search history. Pure Postgres full-text search; never calls
 * executeAgent(), so it stays useful with AI services unavailable. */
export function SearchPageClient({
  initialSavedSearches,
  initialHistory,
  initialQuery = "",
}: {
  initialSavedSearches: SavedSearch[];
  initialHistory: SearchHistoryEntry[];
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [groups, setGroups] = useState<GroupedSearchResults[] | null>(null);
  const [savedSearches, setSavedSearches] = useState(initialSavedSearches);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isSaving, startSaveTransition] = useTransition();

  useEffect(() => {
    if (query.trim().length < 2) {
      setGroups(null);
      return;
    }
    let current = true;
    const timer = setTimeout(() => {
      startTransition(async () => {
        const result = await universalSearch({ query, limit: 50 });
        if (!current) return;
        if (result.success) {
          setGroups(result.data);
          setError(null);
        } else {
          setError(result.error);
        }
      });
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [query]);

  function handleSaveSearch() {
    if (!query.trim()) return;
    startSaveTransition(async () => {
      const result = await createSavedSearch({ name: query, queryText: query, filters: {} });
      if (result.success) {
        setSavedSearches((prev) => [result.data, ...prev]);
        setError(null);
      } else {
        setError(result.error);
      }
    });
  }

  function handleDeleteSaved(id: string) {
    startSaveTransition(async () => {
      const result = await deleteSavedSearch(id);
      if (result.success) {
        setSavedSearches((prev) => prev.filter((s) => s.id !== id));
        setError(null);
      } else {
        setError(result.error);
      }
    });
  }

  const totalResults = groups?.reduce((sum, g) => sum + g.results.length, 0) ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search companies, contacts, promises, objections, coaching, emails…"
            className="h-11 w-full rounded-[8px] border border-border bg-surface pl-10 pr-3 text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          />
        </div>
        {query.trim().length >= 2 && (
          <Button variant="secondary" size="sm" onClick={handleSaveSearch} isLoading={isSaving}>
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save
          </Button>
        )}
      </div>

      <FormError message={error} />

      {!query && (
        <div className="flex flex-col gap-6">
          {savedSearches.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-semibold text-text-primary">Saved searches</h2>
              <div className="flex flex-col gap-2">
                {savedSearches.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-[8px] border border-border bg-surface p-3">
                    <button onClick={() => setQuery(s.query_text ?? s.name)} className="text-sm text-text-primary hover:text-accent-primary">
                      {s.name}
                    </button>
                    <button onClick={() => handleDeleteSaved(s.id)} aria-label={`Delete saved search "${s.name}"`} className="text-text-secondary hover:text-danger">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {initialHistory.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-text-primary">
                <Clock className="h-4 w-4" aria-hidden="true" />
                Recent searches
              </h2>
              <div className="flex flex-wrap gap-2">
                {initialHistory.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => setQuery(h.query_text)}
                    className="rounded-full border border-border bg-surface px-3 py-1 text-xs text-text-secondary hover:border-accent-primary/50"
                  >
                    {h.query_text}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {query.trim().length >= 2 && (
        <div>
          {isPending ? (
            <p className="text-sm text-text-secondary">Searching…</p>
          ) : groups && groups.length === 0 ? (
            <p className="py-8 text-center text-sm text-text-secondary">No results for &quot;{query}&quot;</p>
          ) : (
            <div className="flex flex-col gap-6">
              <p className="text-xs text-text-secondary">{totalResults} result{totalResults !== 1 ? "s" : ""}</p>
              {groups?.map((group) => (
                <section key={group.type}>
                  <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-secondary">
                    {group.label} ({group.results.length})
                  </h3>
                  <div className="flex flex-col gap-2">
                    {group.results.map((r) => (
                      <Link
                        key={r.resultId}
                        href={r.href ?? resultHref(group.type, r.resultId)}
                        className="flex flex-col gap-0.5 rounded-[8px] border border-border bg-surface p-3 hover:border-accent-primary/50"
                      >
                        <span className="text-sm font-medium text-text-primary">{r.resultTitle}</span>
                        {r.resultSubtitle && <span className="text-xs text-text-secondary">{r.resultSubtitle}</span>}
                        {r.resultSnippet && <span className="line-clamp-2 text-sm text-text-secondary">{r.resultSnippet}</span>}
                      </Link>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
