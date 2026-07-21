import Link from "next/link";
import { Building2 } from "lucide-react";
import type { ContactCompanyHistoryEntry } from "@/types/contact";

/**
 * "If the contact changes companies, the relationship stays" — this is
 * where that shows up in the UI. Renders the contact_companies history,
 * most recent first (already ordered by the getContact() query).
 */
export function ContactHistory({ history }: { history: ContactCompanyHistoryEntry[] }) {
  if (history.length === 0) {
    return (
      <div className="rounded-[8px] border border-border bg-surface p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-elevated text-text-secondary">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm text-text-secondary">
            No company history recorded yet.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {history.map((entry) => (
        <div
          key={entry.id}
          className="flex items-center justify-between rounded-[8px] border border-border bg-surface p-4"
        >
          <div>
            {entry.company ? (
              <Link
                href={`/companies/${entry.company.id}`}
                className="font-medium text-text-primary hover:text-accent-primary"
              >
                {entry.company.name}
              </Link>
            ) : (
              <span className="font-medium text-text-secondary">
                (company removed)
              </span>
            )}
            {entry.role_at_company && (
              <p className="text-sm text-text-secondary">{entry.role_at_company}</p>
            )}
          </div>
          <div className="text-right text-sm text-text-secondary">
            {entry.is_current ? (
              <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">
                Current
              </span>
            ) : (
              <span>
                {entry.started_at ?? "?"} – {entry.ended_at ?? "?"}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
