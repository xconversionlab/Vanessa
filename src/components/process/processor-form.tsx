"use client";

import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";
import { EntityResolutionPanel } from "@/components/process/entity-resolution-panel";

interface CompanyOption {
  id: string;
  name: string;
}
interface ContactOption {
  id: string;
  first_name: string;
  last_name: string | null;
  primary_company_id: string | null;
}

/**
 * The Universal Processor's input form. Paste transcript/summary first,
 * then Stage 0 (Smart Entity Resolution, Master Spec Section 18) can
 * detect the company/contact from that text — the manual selectors
 * below double as both a fallback (nothing detected) and an override
 * (detection got it wrong), never the only path. Company/contact
 * selectors are plain server-fetched <select>s (same pattern as
 * CompanyForm/ContactForm in Modules 3-4); Section 18.1 signal 5's AI
 * fuzzy matching is registered but not wired into this form yet — see
 * the entity-resolution delivery note's Known Limitations.
 */
export function ProcessorForm({
  companies,
  contacts,
  onSubmit,
  isPending,
  error,
}: {
  companies: CompanyOption[];
  contacts: ContactOption[];
  onSubmit: (input: {
    transcript: string;
    summary: string;
    company_id: string;
    contact_id: string | null;
  }) => void;
  isPending: boolean;
  error: string | null;
}) {
  const [companyId, setCompanyId] = useState("");
  const [contactId, setContactId] = useState("");
  const [transcript, setTranscript] = useState("");
  const [summary, setSummary] = useState("");

  const availableContacts = useMemo(
    () => contacts.filter((c) => !companyId || c.primary_company_id === companyId),
    [contacts, companyId]
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSubmit({
      transcript,
      summary,
      company_id: companyId,
      contact_id: contactId || null,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="summary">QUO Summary</Label>
        <textarea
          id="summary"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          rows={4}
          placeholder="Paste the QUO call summary here…"
          className="rounded-[8px] border border-border bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="transcript">QUO Transcript</Label>
        <textarea
          id="transcript"
          required
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          rows={16}
          placeholder="Paste the full QUO call transcript here…"
          className="rounded-[8px] border border-border bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        />
      </div>

      <EntityResolutionPanel
        transcript={transcript}
        summary={summary}
        onCompanyResolved={(id) => {
          setCompanyId(id);
          setContactId("");
        }}
        onContactResolved={(id) => setContactId(id)}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="company_id">Company</Label>
          <select
            id="company_id"
            required
            value={companyId}
            onChange={(e) => {
              setCompanyId(e.target.value);
              setContactId("");
            }}
            className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          >
            <option value="">Select a company…</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="contact_id">Contact (optional)</Label>
          <select
            id="contact_id"
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          >
            <option value="">No contact linked</option>
            {availableContacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.first_name} {c.last_name ?? ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      <FormError message={error} />

      <Button type="submit" size="lg" isLoading={isPending} disabled={!companyId || transcript.trim().length < 10} className="self-start">
        Process Call
      </Button>
    </form>
  );
}
