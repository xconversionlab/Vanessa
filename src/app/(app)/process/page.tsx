import type { Metadata } from "next";
import { getCompanies } from "@/actions/companies";
import { getContacts } from "@/actions/contacts";
import { ProcessorClient } from "@/components/process/processor-client";

export const metadata: Metadata = { title: "Process a Call — Vanessa" };

export default async function ProcessPage() {
  const [companiesResult, contactsResult] = await Promise.all([
    getCompanies({}),
    getContacts({}),
  ]);

  const companies = companiesResult.success
    ? companiesResult.data.map((c) => ({ id: c.id, name: c.name }))
    : [];
  const contacts = contactsResult.success
    ? contactsResult.data.map((c) => ({
        id: c.id,
        first_name: c.first_name,
        last_name: c.last_name,
        primary_company_id: c.primary_company_id,
      }))
    : [];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-text-primary">Process a Call</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Paste a QUO transcript and Vanessa will update the timeline, draft
          follow-ups, and coach the call — automatically.
        </p>
      </div>

      <ProcessorClient companies={companies} contacts={contacts} />
    </div>
  );
}
