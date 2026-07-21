import { MapPin, Phone, Mail, Globe, Truck, User } from "lucide-react";
import type { Company } from "@/types/company";
import { COMPANY_TYPE_LABELS } from "@/types/company";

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

/**
 * Facts section of the company profile. Every value here is a verified
 * column — never AI-inferred. Section 13.2's visual language: standard
 * text, an emerald "FACT" pill only where disambiguation is needed
 * (this card's own header does that job for the whole section, so
 * individual pills aren't repeated per field).
 */
export function CompanyFacts({ company }: { company: Company }) {
  const location = [company.address_line1, company.city, company.state, company.zip]
    .filter(Boolean)
    .join(", ");

  const recruitmentStatus =
    company.has_internal_recruiter === true
      ? "Has an internal recruiter"
      : company.has_internal_recruiter === false
        ? "No internal recruiter"
        : null;

  const hiringStatus =
    company.currently_hiring === true
      ? "Currently hiring"
      : company.currently_hiring === false
        ? "Not currently hiring"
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
        <Fact icon={Truck} label="Type" value={COMPANY_TYPE_LABELS[company.company_type]} />
        <Fact icon={User} label="Owner" value={company.owner_name} />
        <Fact icon={MapPin} label="Location" value={location || null} />
        <Fact icon={Phone} label="Phone" value={company.phone} />
        <Fact icon={Mail} label="Email" value={company.email} />
        <Fact icon={Globe} label="Website" value={company.website} />
        <Fact
          icon={Truck}
          label="Fleet size"
          value={company.fleet_size !== null ? String(company.fleet_size) : null}
        />
        <Fact icon={User} label="DOT number" value={company.dot_number} />
        <Fact icon={User} label="Recruitment" value={recruitmentStatus} />
        <Fact icon={User} label="Hiring" value={hiringStatus} />
      </div>

      {company.notes && (
        <div className="mt-4 border-t border-border pt-4">
          <p className="text-xs text-text-secondary">Notes</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-text-primary">
            {company.notes}
          </p>
        </div>
      )}
    </div>
  );
}
