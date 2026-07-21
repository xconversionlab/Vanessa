"use client";

import { useState, useTransition, useEffect } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { getCoachingHistory } from "@/actions/coaching";
import { COACHING_DIMENSIONS, COACHING_DIMENSION_LABELS } from "@/types/coaching";
import type { CoachingReport } from "@/types/coaching";

/**
 * Coaching History (Module 9): search + filters (dimension, score
 * range, date) + pagination. Client Component since filters need
 * interactive round trips without a full page reload — calls the
 * Server Action directly (same pattern as CompanyFilters/EmailList).
 */
export function CoachingHistory({ initialReports, initialTotal }: { initialReports: CoachingReport[]; initialTotal: number }) {
  const [reports, setReports] = useState(initialReports);
  const [total, setTotal] = useState(initialTotal);
  const [search, setSearch] = useState("");
  const [dimension, setDimension] = useState("");
  const [minScore, setMinScore] = useState("");
  const [page, setPage] = useState(1);
  const [isPending, startTransition] = useTransition();
  const pageSize = 20;

  useEffect(() => {
    startTransition(async () => {
      const result = await getCoachingHistory({
        search: search || undefined,
        dimension: dimension || undefined,
        minScore: minScore ? Number(minScore) : undefined,
        page,
        pageSize,
      });
      if (result.success) {
        setReports(result.data.reports);
        setTotal(result.data.total);
      }
    });
  }, [search, dimension, minScore, page]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search coaching notes…"
            className="h-10 w-full rounded-[8px] border border-border bg-surface pl-9 pr-3 text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          />
        </div>
        <select
          value={dimension}
          onChange={(e) => {
            setDimension(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          <option value="">All dimensions</option>
          {COACHING_DIMENSIONS.map((d) => (
            <option key={d} value={d}>
              {COACHING_DIMENSION_LABELS[d]}
            </option>
          ))}
        </select>
        <select
          value={minScore}
          onChange={(e) => {
            setMinScore(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          <option value="">Any score</option>
          {[9, 8, 7, 6, 5].map((s) => (
            <option key={s} value={s}>
              {s}+ overall
            </option>
          ))}
        </select>
      </div>

      {reports.length === 0 ? (
        <p className="py-8 text-center text-sm text-text-secondary">
          {isPending ? "Loading…" : "No coaching reports match those filters."}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {reports.map((r) => (
            <Link
              key={r.interactionId}
              href={`/coaching/${r.interactionId}`}
              className="flex items-center justify-between rounded-[8px] border border-border bg-surface p-4 hover:border-accent-primary/50"
            >
              <div>
                <p className="font-medium text-text-primary">{r.companyName ?? "Unknown company"}</p>
                <p className="text-sm text-text-secondary">
                  {r.contactName ?? "No contact"} · {new Date(r.occurredAt).toLocaleDateString()}
                </p>
              </div>
              <span className="rounded-full bg-accent-primary/15 px-2.5 py-1 text-sm font-medium text-accent-primary">
                {r.summary.overall_score}/10
              </span>
            </Link>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="rounded px-3 py-1.5 text-text-secondary hover:bg-surface-elevated disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-text-secondary">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="rounded px-3 py-1.5 text-text-secondary hover:bg-surface-elevated disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
