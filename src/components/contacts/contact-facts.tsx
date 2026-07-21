import { Phone, Mail, Linkedin, Clock, Building2 } from "lucide-react";
import type { ContactWithCompany } from "@/types/contact";
import { CONTACT_ROLE_LABELS, PREFERRED_CONTACT_METHOD_LABELS } from "@/types/contact";

function Fact({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | null;
}) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
      <div>
        <p className="text-xs text-text-secondary">{label}</p>
        <p className="text-sm text-text-primary">{value}</p>
      </div>
    </div>
  );
}

/** Same facts/AI split as CompanyFacts (Module 3, Section 13.2). */
export function ContactFacts({ contact }: { contact: ContactWithCompany }) {
  const roleLabel = contact.role ? CONTACT_ROLE_LABELS[contact.role] ?? contact.role : null;
  const preferredMethod = contact.preferred_contact_method
    ? PREFERRED_CONTACT_METHOD_LABELS[contact.preferred_contact_method] ??
      contact.preferred_contact_method
    : null;

  return (
    <div className="rounded-[8px] border border-border bg-surface p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-text-primary">Facts</h2>
        <span className="rounded-full bg-fact/15 px-2 py-0.5 text-xs font-medium text-fact">
          FACT
        </span>
      </div>

      <div className="flex flex-col gap-4">
        <Fact
          icon={Building2}
          label="Current company"
          value={
            contact.primary_company
              ? `${contact.primary_company.name}${contact.title ? ` · ${contact.title}` : ""}`
              : null
          }
        />
        <Fact icon={Building2} label="Role" value={roleLabel} />
        <Fact icon={Phone} label="Phone" value={contact.phone} />
        <Fact icon={Mail} label="Email" value={contact.email} />
        <Fact icon={Linkedin} label="LinkedIn" value={contact.linkedin_url} />
        <Fact icon={Phone} label="Preferred contact" value={preferredMethod} />
        <Fact icon={Clock} label="Best time to reach" value={contact.best_time_to_call} />
      </div>

      {contact.notes && (
        <div className="mt-4 border-t border-border pt-4">
          <p className="text-xs text-text-secondary">Notes</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-text-primary">
            {contact.notes}
          </p>
        </div>
      )}
    </div>
  );
}
