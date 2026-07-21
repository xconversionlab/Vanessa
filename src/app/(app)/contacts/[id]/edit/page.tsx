import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getContact } from "@/actions/contacts";
import { getCompanies } from "@/actions/companies";
import { ContactForm } from "@/components/contacts/contact-form";

export const metadata: Metadata = { title: "Edit contact — Vanessa" };

export default async function EditContactPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [contactResult, companiesResult] = await Promise.all([
    getContact(id),
    getCompanies({}),
  ]);

  if (!contactResult.success) {
    if (contactResult.code === "NOT_FOUND") notFound();
    return (
      <div className="mx-auto max-w-2xl px-4 py-8 md:px-6">
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {contactResult.error}
        </div>
      </div>
    );
  }

  const companies = companiesResult.success
    ? companiesResult.data.map((c) => ({ id: c.id, name: c.name }))
    : [];

  const fullName = [contactResult.data.first_name, contactResult.data.last_name]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 md:px-6">
      <h1 className="mb-6 text-xl font-bold text-text-primary">Edit {fullName}</h1>
      <ContactForm contact={contactResult.data} companies={companies} />
    </div>
  );
}
