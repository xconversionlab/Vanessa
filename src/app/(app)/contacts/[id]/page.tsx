import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Mail } from "lucide-react";
import { getContact } from "@/actions/contacts";
import { getContactTimeline } from "@/actions/memory";
import { ContactFacts } from "@/components/contacts/contact-facts";
import { ContactAI } from "@/components/contacts/contact-ai";
import { RelationshipTimeline } from "@/components/memory/relationship-timeline";
import { ContactHistory } from "@/components/contacts/contact-history";
import { ContactDeactivateButton } from "@/components/contacts/contact-deactivate-button";
import { Button } from "@/components/ui/button";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const result = await getContact(id);
  const name = result.success
    ? [result.data.first_name, result.data.last_name].filter(Boolean).join(" ")
    : "Contact";
  return { title: `${name} — Vanessa` };
}

export default async function ContactProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [result, timelineResult] = await Promise.all([getContact(id), getContactTimeline(id, 1, 10)]);

  if (!result.success) {
    if (result.code === "NOT_FOUND") notFound();
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      </div>
    );
  }

  const contact = result.data;
  const fullName = [contact.first_name, contact.last_name].filter(Boolean).join(" ");

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-text-primary">{fullName}</h1>
          {contact.primary_company && (
            <p className="mt-1 text-sm text-text-secondary">
              {contact.title ? `${contact.title} at ` : ""}
              {contact.primary_company.name}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {contact.primary_company_id && (
            <Link href={`/emails/compose?companyId=${contact.primary_company_id}&contactId=${contact.id}`}>
              <Button variant="secondary" size="sm">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                Send email
              </Button>
            </Link>
          )}
          <Link href={`/contacts/${contact.id}/edit`}>
            <Button variant="secondary" size="sm">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          </Link>
          <ContactDeactivateButton contactId={contact.id} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="order-2 flex flex-col gap-6 lg:order-1">
          <div>
            <h2 className="mb-3 text-sm font-semibold text-text-primary">Timeline</h2>
            <RelationshipTimeline events={timelineResult.success ? timelineResult.data.events : []} />
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold text-text-primary">
              Company history
            </h2>
            <ContactHistory history={contact.history} />
          </div>
        </div>

        <div className="order-1 flex flex-col gap-4 lg:order-2">
          <ContactFacts contact={contact} />
          <ContactAI contact={contact} />
        </div>
      </div>
    </div>
  );
}
