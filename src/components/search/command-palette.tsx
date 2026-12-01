"use client";

import { useState, useEffect, useTransition, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, ArrowRight, Loader2 } from "lucide-react";
import { universalSearch } from "@/actions/search";
import type { GroupedSearchResults } from "@/types/search";

/** Static quick-launch actions (Module 12) — navigation shortcuts to
 * already-built pages, not new business logic. */
const QUICK_ACTIONS = [
  { id: "process", label: "Process a transcript", href: "/process" },
  { id: "companies-new", label: "Add a company", href: "/companies/new" },
  { id: "contacts-new", label: "Add a contact", href: "/contacts/new" },
  { id: "emails-compose", label: "Compose an email", href: "/emails/compose" },
  { id: "coaching", label: "View coaching", href: "/coaching" },
  { id: "relationships", label: "Search relationship memory", href: "/relationships/search" },
  { id: "leads", label: "View leads", href: "/leads" },
  { id: "dashboard", label: "Open dashboard", href: "/dashboard" },
];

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

/**
 * Global command palette (Module 12) — Cmd/Ctrl+K anywhere in the app.
 * Quick actions filter instantly (client-side, zero network); a real
 * search query debounces to the server. Never calls executeAgent() —
 * pure Postgres full-text search, works even if AI services are down.
 */
export function CommandPalette() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<GroupedSearchResults[] | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 0);
    } else {
      setQuery("");
      setGroups(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setGroups(null);
      return;
    }
    const timer = setTimeout(() => {
      startTransition(async () => {
        const result = await universalSearch({ query, limit: 20 });
        if (result.success) setGroups(result.data);
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  function navigate(href: string) {
    setIsOpen(false);
    router.push(href);
  }

  const filteredActions = QUICK_ACTIONS.filter((a) =>
    a.label.toLowerCase().includes(query.toLowerCase())
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[10vh]"
      onClick={() => setIsOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-[12px] border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search or jump to an action…"
            className="w-full bg-transparent text-sm text-text-primary placeholder:text-text-secondary focus:outline-none"
          />
          {isPending && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-text-secondary" aria-hidden="true" />}
          <kbd className="hidden shrink-0 rounded border border-border px-1.5 py-0.5 text-xs text-text-secondary sm:block">
            esc
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {query.trim().length < 2 && filteredActions.length > 0 && (
            <div>
              <p className="px-2 py-1 text-xs font-medium text-text-secondary">Quick actions</p>
              {filteredActions.map((a) => (
                <button
                  key={a.id}
                  onClick={() => navigate(a.href)}
                  className="flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-sm text-text-primary hover:bg-surface-elevated"
                >
                  {a.label}
                  <ArrowRight className="h-3.5 w-3.5 text-text-secondary" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {groups && groups.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-text-secondary">No results for &quot;{query}&quot;</p>
          )}

          {groups?.map((group) => (
            <div key={group.type} className="mb-2">
              <p className="px-2 py-1 text-xs font-medium text-text-secondary">{group.label}</p>
              {group.results.slice(0, 5).map((r) => (
                <button
                  key={r.resultId}
                  onClick={() => navigate(r.href ?? resultHref(group.type, r.resultId))}
                  className="flex w-full flex-col items-start rounded-[8px] px-3 py-2 text-left hover:bg-surface-elevated"
                >
                  <span className="text-sm text-text-primary">{r.resultTitle}</span>
                  {r.resultSnippet && (
                    <span className="line-clamp-1 text-xs text-text-secondary">{r.resultSnippet}</span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </div>

        <div className="border-t border-border px-4 py-2 text-xs text-text-secondary">
          <kbd className="rounded border border-border px-1 py-0.5">⌘K / Ctrl+K</kbd> to toggle · Enter to select
        </div>
      </div>
    </div>
  );
}
