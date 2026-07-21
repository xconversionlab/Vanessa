import type { Metadata } from "next";
import { ContactForm } from "@/components/contacts/contact-form";
import { getCompanies } from "@/actions/companies";

export const metadata: Metadata = { title: "Add contact — Vanessa" };

export default async function NewContactPage() {
  const companiesResult = await getCompanies({});
  const companies = companiesResult.success
    ? companiesResult.data.map((c) => ({ id: c.id, name: c.name }))
    : [];

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 md:px-6">
      <h1 className="mb-6 text-xl font-bold text-text-primary">Add a contact</h1>
      <ContactForm companies={companies} />
    </div>
  );
}
