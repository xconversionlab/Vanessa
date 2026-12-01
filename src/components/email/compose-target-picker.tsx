"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface CompanyOption {
  id: string;
  name: string;
}

interface ContactOption {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  primary_company_id: string | null;
}

export function ComposeTargetPicker({
  companies,
  contacts,
}: {
  companies: CompanyOption[];
  contacts: ContactOption[];
}) {
  const router = useRouter();
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? "");
  const [contactId, setContactId] = useState("");

  const availableContacts = useMemo(() => {
    if (!companyId) return [];
    return contacts.filter((c) => c.primary_company_id === companyId);
  }, [companyId, contacts]);

  if (companies.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[8px] border border-border bg-surface py-12 px-6 text-center">
        <Building2 className="h-6 w-6 text-text-secondary" aria-hidden="true" />
        <p className="text-sm font-medium text-text-primary">No companies yet</p>
        <p className="max-w-sm text-sm text-text-secondary">
          Add a company first so Vanessa can link outbound drafts and email tracking to a record.
        </p>
        <Link href="/companies/new">
          <Button size="sm">Add company</Button>
        </Link>
      </div>
    );
  }

  function handleContinue(e: React.FormEvent) {
    e.preventDefault();
    if (!companyId) return;
    const params = new URLSearchParams({ companyId });
    if (contactId) params.set("contactId", contactId);
    router.push(`/emails/compose?${params.toString()}`);
  }

  return (
    <form
      onSubmit={handleContinue}
      className="flex flex-col gap-5 rounded-[8px] border border-border bg-surface p-6"
    >
      <div className="flex items-center gap-2 text-sm text-text-secondary">
        <Mail className="h-4 w-4 text-accent-primary" aria-hidden="true" />
        <span>Select a company and optional contact to open the composer.</span>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="compose-company">Company</Label>
        <select
          id="compose-company"
          value={companyId}
          onChange={(e) => {
            setCompanyId(e.target.value);
            setContactId("");
          }}
          className="h-10 rounded-[8px] border border-border bg-background px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          required
        >
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="compose-contact">Contact (optional)</Label>
        <select
          id="compose-contact"
          value={contactId}
          onChange={(e) => setContactId(e.target.value)}
          className="h-10 rounded-[8px] border border-border bg-background px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        >
          <option value="">No specific contact</option>
          {availableContacts.map((c) => {
            const fullName = [c.first_name, c.last_name].filter(Boolean).join(" ");
            return (
              <option key={c.id} value={c.id}>
                {fullName}
                {c.email ? ` (${c.email})` : ""}
              </option>
            );
          })}
        </select>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={!companyId}>
          Continue to composer
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </form>
  );
}
