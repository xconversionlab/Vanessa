import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEmailTemplates } from "@/actions/email";
import { EmailComposer } from "@/components/email/email-composer";

export const metadata: Metadata = { title: "Compose email — Vanessa" };

export default async function ComposeEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string; contactId?: string }>;
}) {
  const { companyId, contactId } = await searchParams;
  if (!companyId) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) notFound();

  const { data: company } = await supabase
    .from("companies")
    .select("id, name")
    .eq("id", companyId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!company) notFound();

  let contact = null;
  if (contactId) {
    const { data: contactRow } = await supabase
      .from("contacts")
      .select("id, first_name, last_name, email")
      .eq("id", contactId)
      .eq("user_id", user.id)
      .maybeSingle();
    contact = contactRow;
  }

  const templatesResult = await getEmailTemplates();
  const templates = templatesResult.success ? templatesResult.data : [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <h1 className="mb-1 text-xl font-bold text-text-primary">Compose email</h1>
      <p className="mb-6 text-sm text-text-secondary">
        {company.name}
        {contact ? ` · ${contact.first_name} ${contact.last_name ?? ""}` : ""}
      </p>
      <EmailComposer
        companyId={company.id}
        contactId={contact?.id ?? null}
        contactEmail={contact?.email ?? null}
        contactName={contact ? `${contact.first_name} ${contact.last_name ?? ""}`.trim() : null}
        templates={templates}
      />
    </div>
  );
}
