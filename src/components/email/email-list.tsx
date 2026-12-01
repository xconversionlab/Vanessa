"use client";

import { useState, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { cancelQueuedEmail } from "@/actions/email";
import { EMAIL_STATUS_LABELS } from "@/types/email";
import { cn } from "@/lib/utils/cn";
import type { Email } from "@/types/email";

const STATUS_TONE: Record<string, string> = {
  draft: "bg-surface-elevated text-text-secondary",
  queued: "bg-accent-primary/15 text-accent-primary",
  sending: "bg-accent-primary/15 text-accent-primary",
  sent: "bg-success/15 text-success",
  delivered: "bg-success/15 text-success",
  opened: "bg-ai/15 text-ai",
  clicked: "bg-ai/15 text-ai",
  bounced: "bg-danger/15 text-danger",
  complained: "bg-danger/15 text-danger",
  failed: "bg-danger/15 text-danger",
  cancelled: "bg-surface-elevated text-text-secondary",
};

/** Searchable email list (Module 8) — by subject, recipient, status,
 * client-side filtered over the server-fetched set (search by
 * company/contact/template/date/provider happens server-side via
 * searchEmails()'s filters; this adds instant subject/recipient
 * filtering on top without a round trip per keystroke). Queued emails
 * can be cancelled before they send. */
export function EmailList({ emails }: { emails: Email[] }) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    if (!search.trim()) return emails;
    const q = search.toLowerCase();
    return emails.filter(
      (e) =>
        e.subject?.toLowerCase().includes(q) ||
        e.to_email?.toLowerCase().includes(q) ||
        e.to_name?.toLowerCase().includes(q)
    );
  }, [emails, search]);

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by subject or recipient…"
          className="h-10 w-full rounded-[8px] border border-border bg-surface pl-9 pr-3 text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        />
      </div>

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-text-secondary">No emails found.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((email) => (
            <EmailRow key={email.id} email={email} />
          ))}
        </div>
      )}
    </div>
  );
}

function EmailRow({ email }: { email: Email }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleCancel(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setError(null);
    startTransition(async () => {
      const result = await cancelQueuedEmail(email.id);
      if (result.success) {
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  const content = (
    <>
      <div className="min-w-0">
        <p className="truncate font-medium text-text-primary">{email.subject ?? "(no subject)"}</p>
        <p className="truncate text-sm text-text-secondary">
          {email.to_name ?? email.to_email} · {new Date(email.created_at).toLocaleDateString()}
        </p>
        {error && (
          <p className="mt-1 text-xs text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", STATUS_TONE[email.status] ?? STATUS_TONE.draft)}>
          {EMAIL_STATUS_LABELS[email.status] ?? email.status}
        </span>
        {email.status === "queued" && (
          <button
            type="button"
            onClick={handleCancel}
            disabled={isPending}
            title="Cancel this queued email"
            aria-label="Cancel this queued email"
            className="rounded p-1 text-text-secondary hover:bg-danger/10 hover:text-danger disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </>
  );

  if (email.company_id) {
    return (
      <Link
        href={`/companies/${email.company_id}`}
        className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border bg-surface p-4 hover:border-accent-primary/50"
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border bg-surface p-4">
      {content}
    </div>
  );
}
