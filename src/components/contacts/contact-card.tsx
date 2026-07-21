import Link from "next/link";
import { User, Building2 } from "lucide-react";
import type { ContactWithCompany } from "@/types/contact";
import { CONTACT_ROLE_LABELS } from "@/types/contact";

export function ContactCard({ contact }: { contact: ContactWithCompany }) {
  const fullName = [contact.first_name, contact.last_name].filter(Boolean).join(" ");
  const roleLabel = contact.role ? CONTACT_ROLE_LABELS[contact.role] ?? contact.role : null;

  return (
    <Link
      href={`/contacts/${contact.id}`}
      className="flex flex-col gap-3 rounded-[8px] border border-border bg-surface p-4 transition-colors hover:border-accent-primary/50"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-elevated text-text-secondary">
          <User className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <h3 className="font-medium text-text-primary">{fullName}</h3>
          <p className="text-sm text-text-secondary">
            {[contact.title, roleLabel].filter(Boolean).join(" · ") || "No title"}
          </p>
        </div>
      </div>

      {contact.primary_company && (
        <div className="flex items-center gap-1.5 text-sm text-text-secondary">
          <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
          {contact.primary_company.name}
        </div>
      )}
    </Link>
  );
}
