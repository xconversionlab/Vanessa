"use client";

import { useState, useTransition, useEffect } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { searchRelationshipMemory } from "@/actions/memory";

interface SearchResult {
  id: string;
  companyId: string | null;
  companyName: string | null;
  occurredAt: string;
  summary: string | null;
}

/** Relationship Search (Module 10) — full-text search across the
 * accumulated interaction history (reuses interactions.fts, Module 2's
 * existing generated column and index — no new search infrastructure). */
export function RelationshipSearch({ initialResults, initialTotal }: { initialResults: SearchResult[]; initialTotal: number }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(initialResults);
  const [total, setTotal] = useState(initialTotal);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!query.trim()) {
      setResults(initialResults);
      setTotal(initialTotal);
      return;
    }
    const timer = setTimeout(() => {
      startTransition(async () => {
        const result = await searchRelationshipMemory({ search: query, page: 1, pageSize: 20 });
        if (result.success) {
          setResults(result.data.interactions);
          setTotal(result.data.total);
        }
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [query, initialResults, initialTotal]);

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search promises, objections, buying signals, keywords…"
          className="h-11 w-full rounded-[8px] border border-border bg-surface pl-10 pr-3 text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        />
      </div>

      {isPending && <p className="text-sm text-text-secondary">Searching…</p>}

      {!isPending && results.length === 0 ? (
        <p className="py-8 text-center text-sm text-text-secondary">
          {query ? "No matches found." : "Search across every company's history."}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {results.map((r) => (
            <Link
              key={r.id}
              href={r.companyId ? `/relationships/${r.companyId}` : "#"}
              className="flex flex-col gap-1 rounded-[8px] border border-border bg-surface p-4 hover:border-accent-primary/50"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-text-primary">{r.companyName ?? "Unknown company"}</p>
                <time className="text-xs text-text-secondary">{new Date(r.occurredAt).toLocaleDateString()}</time>
              </div>
              {r.summary && <p className="text-sm text-text-secondary">{r.summary}</p>}
            </Link>
          ))}
          {total > results.length && (
            <p className="text-center text-xs text-text-secondary">Showing {results.length} of {total} results</p>
          )}
        </div>
      )}
    </div>
  );
}
