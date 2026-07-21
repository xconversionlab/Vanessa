import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { getContacts } from "@/actions/contacts";
import { ContactCard } from "@/components/contacts/contact-card";
import { ContactFilters } from "@/components/contacts/contact-filters";
import { Button } from "@/components/ui/button";
import type { ContactFilters as ContactFiltersType } from "@/types/contact";

export const metadata: Metadata = { title: "Contacts — Vanessa" };

async function ContactList({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; role?: string }>;
}) {
  const resolvedParams = await searchParams;
  const filters: ContactFiltersType = {
    search: resolvedParams.search,
    role: resolvedParams.role,
  };

  const result = await getContacts(filters);

  if (!result.success) {
    return (
      <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
        {result.error}
      </div>
    );
  }

  if (result.data.length === 0) {
    const hasFilters = Boolean(resolvedParams.search || resolvedParams.role);
    return (
      <div className="flex flex-col items-center gap-3 rounded-[8px] border border-border bg-surface py-16 text-center">
        <p className="text-text-primary">
          {hasFilters ? "No contacts match those filters." : "No contacts yet."}
        </p>
        {!hasFilters && (
          <Link href="/contacts/new">
            <Button size="sm">Add your first contact</Button>
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {result.data.map((contact) => (
        <ContactCard key={contact.id} contact={contact} />
      ))}
    </div>
  );
}

export default function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; role?: string }>;
}) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Contacts</h1>
        <Link href="/contacts/new">
          <Button size="sm">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add contact
          </Button>
        </Link>
      </div>

      <div className="mb-6">
        <Suspense>
          <ContactFilters />
        </Suspense>
      </div>

      <Suspense fallback={<ContactListSkeleton />}>
        <ContactList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function ContactListSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-[8px] border border-border bg-surface" />
      ))}
    </div>
  );
}
